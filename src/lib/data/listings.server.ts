import { earningFirst, earningStatus, type EarningStatus } from "@/lib/earning-status";
import { incomeWindow } from "@/lib/income-averages";
import { getGenuineCompletedSales } from "@/lib/data/genuine-sales";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import { MOCK_LISTINGS, getListingById as getMockListingById, getListingBySlug as getMockListingBySlug } from "@/lib/mock-data";
import type { Listing } from "@/lib/types";
import { mapListing } from "./map-listing";
import { DEFAULT_FILTERS, MarketplaceFilters, PAGE_SIZE } from "@/lib/marketplace-filters";
import { listAllAuthUsers } from "@/lib/notifications";

// Every function here is defensive on purpose: if Supabase isn't
// configured, or the real query fails for any reason (including this
// sandbox's own network restrictions during development), we fall back to
// the bundled mock data rather than crash a Server Component. A console
// warning marks whenever that fallback happens so it's easy to spot once
// this runs somewhere with real network access.

export async function getPublishedListings(limit?: number): Promise<Listing[]> {
  try {
    const supabase = await createClient();
    if (!supabase) return limit ? MOCK_LISTINGS.slice(0, limit) : MOCK_LISTINGS;

    let query = supabase
      .from("listings")
      .select("*")
      // Sold listings stay visible (with a Sold badge, handled by the UI)
      // rather than disappearing from the catalog the instant they're
      // bought — only draft/pending_review/archived rows are excluded.
      .in("status", ["published", "sold"])
      .order("created_at", { ascending: false });
    if (limit) query = query.limit(limit);

    const { data: rows, error } = await query;
    if (error || !rows || rows.length === 0) {
      if (error) console.warn("[listings] getPublishedListings falling back to mock data:", error.message);
      return limit ? MOCK_LISTINGS.slice(0, limit) : MOCK_LISTINGS;
    }

    const ids = rows.map((r) => r.id);
    const sellerIds = [...new Set(rows.map((r) => r.seller_id))];

    const [{ data: sellers }, { data: monthlyStats }, { data: socialStats }] = await Promise.all([
      supabase.from("profiles").select("*").in("id", sellerIds),
      supabase.from("listing_monthly_stats").select("*").in("listing_id", ids),
      supabase.from("listing_social_stats").select("*").in("listing_id", ids),
    ]);

    const sellerById = new Map((sellers ?? []).map((s) => [s.id, s]));

    return rows.map((row) =>
      mapListing(row, CATEGORY_MAP[row.category_id]?.quickStats ?? [], {
        seller: sellerById.get(row.seller_id),
        monthlyStats: (monthlyStats ?? []).filter((m) => m.listing_id === row.id),
        socialStats: (socialStats ?? []).filter((s) => s.listing_id === row.id),
      })
    );
  } catch (err) {
    console.warn("[listings] getPublishedListings falling back to mock data (unexpected error):", err);
    return limit ? MOCK_LISTINGS.slice(0, limit) : MOCK_LISTINGS;
  }
}

// ---------- /buy marketplace: server-driven filtering, sorting, pagination ----------
//
// Every filter that lives on a plain `listings` column (category, price,
// business age, status, keyword/category-name search) is pushed down to
// Postgres — no "fetch every listing and filter in JS" here. The one
// exception is "Income generating" and the income sort: monthly income is a
// derived average over each listing's Proof of Income entries
// (listing_monthly_stats), not a maintained column (the legacy
// `listings.monthly_income` column is never written by the seller forms —
// see map-listing.ts's computeAutoQuickStats), so it can't be compared or
// sorted with a plain SQL predicate. When that filter/sort is active, every
// *other* filter still narrows the candidate set in Postgres first; only
// that already-narrowed set (capped well below "the whole table") is pulled
// down to aggregate income in memory. See the buy-page-redesign addendum for
// the full writeup of this trade-off.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
// Supabase's PostgrestFilterBuilder type changes shape with every chained
// call, so these helpers (which build the query up incrementally and pass
// it between functions) alias it to a single named `any` rather than
// sprinkling the literal keyword through every function signature below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseQuery = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseClientAny = any;

const STATUS_LISTS: Record<MarketplaceFilters["status"], string[]> = {
  available: ["published"],
  sold: ["sold"],
  all: ["published", "sold"],
};

export interface MarketplaceQueryResult {
  listings: Listing[];
  total: number;
  error: boolean;
}

function sanitizeForIlike(q: string): string {
  return q.replace(/[%,()]/g, " ").trim();
}

function applySearchAndAgeFilters(query: SupabaseQuery, filters: MarketplaceFilters) {
  if (filters.q) {
    const term = sanitizeForIlike(filters.q);
    if (term) {
      const matchedCategoryIds = CATEGORIES.filter((c) => c.name.toLowerCase().includes(term.toLowerCase())).map((c) => c.id);
      const parts = [`title.ilike.%${term}%`, `overview.ilike.%${term}%`];
      if (matchedCategoryIds.length) parts.push(`category_id.in.(${matchedCategoryIds.join(",")})`);
      query = query.or(parts.join(","));
    }
  }

  if (filters.ageMin !== null || filters.ageMax !== null) {
    const rangeCond = (col: string) => {
      const parts: string[] = [];
      if (filters.ageMin !== null) parts.push(`${col}.gte.${filters.ageMin}`);
      if (filters.ageMax !== null) parts.push(`${col}.lte.${filters.ageMax}`);
      return parts.length > 1 ? `and(${parts.join(",")})` : parts[0];
    };
    // business_age_years covers most categories; channel_age_years is
    // YouTube Channels' own age field (see map-listing.ts's businessAgeYears
    // fallback chain). Domains' free-text domain_age isn't numerically
    // filterable at the database level and is intentionally left out of this
    // range filter — a pre-existing data-modeling gap, not something to work
    // around with a full-table client-side fetch.
    query = query.or(`${rangeCond("business_age_years")},${rangeCond("channel_age_years")}`);
  }

  return query;
}

function applyCommonFilters(query: SupabaseQuery, filters: MarketplaceFilters) {
  query = query.in("status", STATUS_LISTS[filters.status]);
  if (filters.categoryIds.length) query = query.in("category_id", filters.categoryIds);
  if (filters.priceMin !== null) query = query.gte("price", filters.priceMin);
  if (filters.priceMax !== null) query = query.lte("price", filters.priceMax);
  return applySearchAndAgeFilters(query, filters);
}

function applySort(query: SupabaseQuery, sort: MarketplaceFilters["sort"]) {
  if (sort === "price-asc") return query.order("price", { ascending: true });
  if (sort === "price-desc") return query.order("price", { ascending: false });
  return query.order("created_at", { ascending: false }); // "newest" default; income-desc is handled separately
}

async function hydrateRows(supabase: SupabaseClientAny, rows: Row[]): Promise<Listing[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const sellerIds = [...new Set(rows.map((r) => r.seller_id))];
  const [sellersRes, monthlyRes] = await Promise.all([
    supabase.from("profiles").select("*").in("id", sellerIds),
    supabase.from("listing_monthly_stats").select("*").in("listing_id", ids),
  ]);
  const sellers: Row[] = sellersRes?.data ?? [];
  const monthlyStats: Row[] = monthlyRes?.data ?? [];
  const sellerById = new Map<string, Row>(sellers.map((s): [string, Row] => [s.id, s]));
  return rows.map((row) =>
    mapListing(row, CATEGORY_MAP[row.category_id]?.quickStats ?? [], {
      seller: sellerById.get(row.seller_id),
      monthlyStats: monthlyStats.filter((m) => m.listing_id === row.id),
    })
  );
}

function filterMockMarketplaceListings(filters: MarketplaceFilters): MarketplaceQueryResult {
  const statuses = STATUS_LISTS[filters.status];
  let list = MOCK_LISTINGS.filter((l) => statuses.includes(l.status));

  if (filters.q) {
    const term = filters.q.toLowerCase();
    const matchedCategoryIds = CATEGORIES.filter((c) => c.name.toLowerCase().includes(term)).map((c) => c.id);
    list = list.filter(
      (l) => l.title.toLowerCase().includes(term) || l.overview.toLowerCase().includes(term) || matchedCategoryIds.includes(l.categoryId)
    );
  }
  if (filters.categoryIds.length) list = list.filter((l) => filters.categoryIds.includes(l.categoryId));
  if (filters.priceMin !== null) list = list.filter((l) => l.price >= filters.priceMin!);
  if (filters.priceMax !== null) list = list.filter((l) => l.price <= filters.priceMax!);
  if (filters.ageMin !== null) list = list.filter((l) => l.businessAgeYears !== undefined && l.businessAgeYears >= filters.ageMin!);
  if (filters.ageMax !== null) list = list.filter((l) => l.businessAgeYears !== undefined && l.businessAgeYears <= filters.ageMax!);
  if (filters.income === "yes") list = list.filter((l) => l.earning === "earning");
  if (filters.income === "no") list = list.filter((l) => l.earning !== "earning");

  if (filters.sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
  else if (filters.sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
  else if (filters.sort === "income-desc")
    list = [...list].sort((a, b) => ((b.quickStats.monthly_income as number) || 0) - ((a.quickStats.monthly_income as number) || 0));
  else if (filters.sort === "recommended") list = earningFirst(list, (l) => l.earning ?? "pre_revenue", (l) => l.createdAt);
  else list = [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const total = list.length;
  const from = (filters.page - 1) * PAGE_SIZE;
  return { listings: list.slice(from, from + PAGE_SIZE), total, error: false };
}

export async function getMarketplaceListings(filters: MarketplaceFilters): Promise<MarketplaceQueryResult> {
  try {
    const supabase = await createClient();
    if (!supabase) return filterMockMarketplaceListings(filters);

    // Step 4: "Earning first" (the default order) also needs each listing's income.
    const needsIncomeAggregate = filters.income !== "any" || filters.sort === "income-desc" || filters.sort === "recommended";

    if (!needsIncomeAggregate) {
      const from = (filters.page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase.from("listings").select("*", { count: "exact" });
      query = applyCommonFilters(query, filters);
      query = applySort(query, filters.sort);
      query = query.range(from, to);

      const { data: rows, error, count } = await query;
      if (error) {
        console.warn("[listings] getMarketplaceListings query failed:", error.message);
        return { listings: [], total: 0, error: true };
      }
      const listings = await hydrateRows(supabase, rows ?? []);
      return { listings, total: count ?? listings.length, error: false };
    }

    // Income filter/sort path — narrow everything else in Postgres first.
    const CANDIDATE_CAP = 1000;
    let candidateQuery = supabase.from("listings").select("id, price, created_at, revenue_status").limit(CANDIDATE_CAP);
    candidateQuery = applyCommonFilters(candidateQuery, filters);

    const { data: candidates, error: candidateError } = await candidateQuery;
    if (candidateError) {
      console.warn("[listings] getMarketplaceListings candidate query failed:", candidateError.message);
      return { listings: [], total: 0, error: true };
    }
    if (!candidates || candidates.length === 0) return { listings: [], total: 0, error: false };

    const candidateIds = candidates.map((c: Row) => c.id);
    const { data: incomeRows, error: incomeError } = await supabase
      .from("listing_monthly_stats")
      .select("listing_id, month, income")
      .in("listing_id", candidateIds);
    if (incomeError) {
      console.warn("[listings] getMarketplaceListings income aggregate failed:", incomeError.message);
      return { listings: [], total: 0, error: true };
    }

    // Step 4 (Dec 26 2026): the same 12-month average and earning rule as the
    // listing cards (src/lib/earning-status.ts), so filter, order and label agree.
    const pointsByListing = new Map<string, { month: string; income: number }[]>();
    for (const row of incomeRows ?? []) {
      if (typeof row.income !== "number") continue;
      const arr = pointsByListing.get(row.listing_id) ?? [];
      arr.push({ month: String(row.month).slice(0, 7), income: row.income });
      pointsByListing.set(row.listing_id, arr);
    }
    const avgIncomeById = new Map<string, number | undefined>();
    const earningById = new Map<string, EarningStatus>();
    for (const c of candidates as Row[]) {
      const pts = pointsByListing.get(c.id);
      const avg = pts && pts.length ? incomeWindow(pts, 12).average : undefined;
      avgIncomeById.set(c.id, avg);
      earningById.set(c.id, earningStatus(c.revenue_status ?? null, avg));
    }

    let filteredCandidates = candidates;
    if (filters.income === "yes") {
      filteredCandidates = candidates.filter((c: Row) => earningById.get(c.id) === "earning");
    } else if (filters.income === "no") {
      filteredCandidates = candidates.filter((c: Row) => earningById.get(c.id) !== "earning");
    }

    const sorted = (filters.sort === "recommended"
      ? earningFirst(filteredCandidates as Row[], (c) => earningById.get(c.id) ?? "pre_revenue", (c) => c.created_at)
      : [...filteredCandidates]
    ).sort((a: Row, b: Row) => {
      if (filters.sort === "recommended") return 0; // already in Earning-first order
      if (filters.sort === "income-desc") return (avgIncomeById.get(b.id) ?? -1) - (avgIncomeById.get(a.id) ?? -1);
      if (filters.sort === "price-asc") return Number(a.price) - Number(b.price);
      if (filters.sort === "price-desc") return Number(b.price) - Number(a.price);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    const total = sorted.length;
    const from = (filters.page - 1) * PAGE_SIZE;
    const pageIds = sorted.slice(from, from + PAGE_SIZE).map((c: Row) => c.id);
    if (pageIds.length === 0) return { listings: [], total, error: false };

    const { data: pageRows, error: pageError } = await supabase.from("listings").select("*").in("id", pageIds);
    if (pageError || !pageRows) {
      console.warn("[listings] getMarketplaceListings page fetch failed:", pageError?.message);
      return { listings: [], total: 0, error: true };
    }
    const rowById = new Map(pageRows.map((r: Row) => [r.id, r]));
    const orderedRows = pageIds.map((id) => rowById.get(id)).filter(Boolean) as Row[];
    const listings = await hydrateRows(supabase, orderedRows);
    return { listings, total, error: false };
  } catch (err) {
    console.warn("[listings] getMarketplaceListings unexpected error:", err);
    return { listings: [], total: 0, error: true };
  }
}

// Platform-wide count of profiles that have completed identity verification
// (profiles.is_verified) — used by the homepage stats bar's "Verified
// sellers" tile (Sep 7 2026). Deliberately NOT scoped to whether that seller
// currently has any active listings: a seller who has been through
// verification should show up in this count immediately, even before their
// first listing goes live, rather than only appearing once they also happen
// to have live inventory (see src/app/page.tsx's own comment at the call
// site for the full story of why this changed from the earlier
// listings-scoped count).
export async function getVerifiedSellerCount(): Promise<number> {
  try {
    const supabase = await createClient();
    if (!supabase) return 0;
    const { count, error } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("is_verified", true);
    if (error) {
      console.warn("[listings] getVerifiedSellerCount failed:", error.message);
      return 0;
    }
    return count ?? 0;
  } catch (err) {
    console.warn("[listings] getVerifiedSellerCount unexpected error:", err);
    return 0;
  }
}

// Platform-wide count of every registered seller (profiles.role = "seller"),
// verified or not — used by the homepage stats bar's "Active Sellers" tile
// (Sep 17 2026: "eitar value hobe marketplace e total seller er soman" —
// this stat's value should equal the marketplace's total seller count).
// Deliberately not scoped to whether that seller currently has a live
// listing, same reasoning as getVerifiedSellerCount above — a seller who
// just registered should count immediately, not only once their first
// listing goes live.
export async function getSellerCount(): Promise<number> {
  try {
    const supabase = await createClient();
    if (!supabase) return 0;
    const { count, error } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "seller");
    if (error) {
      console.warn("[listings] getSellerCount failed:", error.message);
      return 0;
    }
    return count ?? 0;
  } catch (err) {
    console.warn("[listings] getSellerCount unexpected error:", err);
    return 0;
  }
}

// Platform-wide count of every registered buyer + seller (profiles.role in
// ("buyer", "seller")), excluding admin accounts — used by the homepage
// stats bar's "Sellers & Buyers" tile (Sep 21 2026: "eitar name change kore
// Sellers & Buyers diba, eita total buyer and seller er soman hobe" — the
// tile was renamed from "Active Sellers" and its value changed from the
// seller-only count to the combined buyer+seller count).
//
// Sep 21 2026 follow-up ("fake registration korse onekei eita kivabe off
// kora jai. jara email verified korbe only tarai buyer and seller hobe" —
// this stat should only count accounts that have actually verified their
// email): a spam wave of bot signups was inflating this number with
// accounts that never clicked their confirmation link and (since "Confirm
// email" is required to log in — see email-verification-flow-addendum)
// can't actually do anything on the platform. Cross-references `profiles`
// against `auth.users.email_confirmed_at` (only available via the admin
// API, hence `createAdminClient()` + `listAllAuthUsers()` instead of the
// plain `.from("profiles")` count query this used before) so an unverified
// signup — real or bot — doesn't count until it's confirmed.
export async function getSellerAndBuyerCount(): Promise<number> {
  try {
    const admin = createAdminClient();
    if (!admin) return 0;
    const [{ data: profiles, error }, authUsers] = await Promise.all([
      admin.from("profiles").select("id, role").in("role", ["buyer", "seller"]),
      listAllAuthUsers(admin),
    ]);
    if (error || !profiles) {
      console.warn("[listings] getSellerAndBuyerCount failed:", error?.message);
      return 0;
    }
    const confirmedIds = new Set(authUsers.filter((u) => u.email_confirmed_at).map((u) => u.id));
    return profiles.filter((p) => confirmedIds.has(p.id)).length;
  } catch (err) {
    console.warn("[listings] getSellerAndBuyerCount unexpected error:", err);
    return 0;
  }
}

// Shared by getListingById and getListingBySlug (Sep 16, 2026 slug-URL
// change) — both resolve to the same `listings` row shape by different
// columns, then need identical hydration (seller profile, stats, SEO data,
// FAQs, comments, images, GA/YouTube data, structured assets). Pulled out
// so that logic — and any future change to it — only lives in one place.
// Row shape is intentionally loose here, matching map-listing.ts's own Row
// type just below it in the call chain (mapListing's first argument).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function hydrateListingRow(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, row: Record<string, any>): Promise<Listing> {
  const id = row.id as string;
  const [
    { data: seller },
    { data: monthlyStats },
    { data: seo },
    { data: socialStats },
    { data: faqs },
    { data: comments },
    { data: images },
    { data: gaLiveStats },
    { data: copyrightNotes },
    { data: topVideos },
    { data: channelOverview },
    { data: listingAssets },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", row.seller_id).maybeSingle(),
    supabase.from("listing_monthly_stats").select("*").eq("listing_id", id),
    supabase.from("listing_seo_data").select("*").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_social_stats").select("*").eq("listing_id", id),
    supabase.from("listing_faqs").select("*").eq("listing_id", id),
    supabase.from("comments").select("*").eq("listing_id", id),
    supabase.from("listing_images").select("*").eq("listing_id", id),
    // Real, live Google Analytics connection (src/lib/google-analytics.ts)
    // — a separate table gated by its own RLS (public for published
    // listings), so a missing/errored query here just means "not
    // connected," never a reason to fail the whole page.
    supabase.from("listing_ga_public_stats").select("*").eq("listing_id", id).maybeSingle(),
    // YouTube Channels category only (Design & Development New.pdf, Sep
    // 4 2026) — missing rows just mean neither section renders.
    supabase.from("listing_copyright_notes").select("*").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_top_videos").select("*").eq("listing_id", id),
    supabase.from("listing_youtube_channel_overview").select("*").eq("listing_id", id).maybeSingle(),
    // Asset Transfer System v2's structured asset list (migration 036) —
    // `listing_assets_select` is public (`using (true)`), same as
    // listing_images/listing_faqs, so this is safe for any visitor.
    supabase.from("listing_assets").select("*").eq("listing_id", id).order("position", { ascending: true }),
  ]);

  let authorNames: Record<string, string> = {};
  const authorIds = [...new Set((comments ?? []).map((c) => c.author_id))];
  if (authorIds.length) {
    const { data: authors } = await supabase.from("profiles").select("id, full_name").in("id", authorIds);
    authorNames = Object.fromEntries((authors ?? []).map((a) => [a.id, a.full_name ?? "Member"]));
  }

  // Live, auto-updating seller stats for the Seller panel: email-verified
  // badge, how many of this seller's listings are currently live, and
  // their lifetime sales total. This intentionally goes through the
  // admin/service-role client rather than the RLS-scoped `supabase`
  // client above: `orders` is private under RLS (orders_select_involved —
  // only the buyer or seller can select a given order), and whether an
  // email is confirmed lives on auth.users, which no RLS policy can ever
  // expose. Only aggregate, non-sensitive values are read here — a count,
  // a dollar sum, a boolean — never a raw order row, buyer identity, or
  // the seller's actual email address — so unlike the admin dashboard's
  // use of this same client, this is safe to compute for any visitor
  // viewing the listing, not just the seller or an admin. Degrades to
  // zeros/false (same graceful pattern as every other function in this
  // file) if the service-role key isn't configured or a query fails.
  let sellerStats:
    | {
        emailVerified: boolean;
        activeListingsCount: number;
        completedSalesCount: number;
        lifetimeSalesAmount: number;
        reviewCount: number;
        avgRating: number | null;
      }
    | undefined;
  const admin = createAdminClient();
  if (admin) {
    try {
      const [{ count: activeListingsCount }, { data: sellerOrders }, { data: authUserData }, { data: reviewStatsRows }] = await Promise.all([
        admin.from("listings").select("id", { count: "exact", head: true }).eq("seller_id", row.seller_id).eq("status", "published"),
        // "Completed sales" / lifetime sales $ counts only orders whose
        // payment has actually been released to the seller (status =
        // "completed", i.e. the "Payment Released to Seller" label in the
        // admin dashboard) — NOT "in_escrow" ("Payment Received from
        // Buyer"), which just means Stripe collected the buyer's payment
        // but the funds are still held in escrow, not yet a finished sale
        // from the seller's point of view. Originally this also counted
        // in_escrow orders, which inflated the count/total with sales that
        // hadn't actually paid out yet (caught Sep 8, 2026 when a real
        // seller's panel showed 5 "completed sales" while only 2 orders
        // had actually reached "Payment Released to Seller").
        // 26 Dec 2026 (Master Blueprint): admin/test buyers and self-purchases no longer count.
        getGenuineCompletedSales(admin, row.seller_id).then((data) => ({ data })),
        admin.auth.admin.getUserById(row.seller_id),
        // Mutual buyer/seller reviews (Sep 24, 2026 — 057_order_reviews.sql).
        // get_seller_review_stats() already applies the double-blind reveal
        // filter and only counts buyer->seller reviews, so this is the
        // final public number — no further filtering needed here.
        admin.rpc("get_seller_review_stats", { p_seller_id: row.seller_id }),
      ]);
      const reviewStats = reviewStatsRows?.[0];
      sellerStats = {
        emailVerified: !!authUserData?.user?.email_confirmed_at,
        activeListingsCount: activeListingsCount ?? 0,
        completedSalesCount: (sellerOrders ?? []).length,
        lifetimeSalesAmount: (sellerOrders ?? []).reduce((sum, o) => sum + Number(o.amount), 0),
        reviewCount: reviewStats?.review_count ?? 0,
        avgRating: reviewStats?.avg_rating === null || reviewStats?.avg_rating === undefined ? null : Number(reviewStats.avg_rating),
      };
    } catch (err) {
      console.warn("[listings] hydrateListingRow: seller stats lookup failed, showing zeros:", err);
    }
  }

  return mapListing(row, CATEGORY_MAP[row.category_id]?.quickStats ?? [], {
    seller,
    sellerStats,
    monthlyStats: monthlyStats ?? [],
    seo,
    socialStats: socialStats ?? [],
    faqs: faqs ?? [],
    comments: comments ?? [],
    authorNames,
    images: images ?? [],
    gaLiveStats,
    copyrightNotes,
    topVideos: topVideos ?? [],
    channelOverview,
    listingAssets: listingAssets ?? [],
  });
}

// Sep 21, 2026 ("listing publish korar age, pore, admin theke and seller
// theke o [preview dekhar system]" — an all-status preview system, usable
// both before and after a listing goes live, from both the admin dashboard
// and the seller dashboard): listings_select_published (schema.sql) only
// ever returns a row here for a published/sold listing or the listing's own
// seller (seller_id = auth.uid()) — by design, so a random visitor can never
// browse someone else's draft. That already lets a seller preview their own
// unpublished listing (the seller dashboard's "Preview" link already goes
// straight to /listing/[slug]), but it blocks an ADMIN from previewing a
// listing — e.g. to check it over before Approve/Reject — since the admin
// isn't its seller.
//
// Rather than loosen the RLS policy itself (which would make every draft
// listing readable by any authenticated client, not just this
// server-rendered page), this re-checks with the service-role client ONLY
// after confirming server-side that the signed-in visitor is actually an
// admin — the same "never trust the caller, re-verify in the database"
// posture as requireAdmin() and every admin Server Action in this codebase.
// It only ever runs as a fallback once the RLS-scoped query above has
// already come back empty, so normal traffic (public buyers viewing live
// listings) never pays for the extra auth/profile lookup.
async function getAdminBypassRow(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  column: "id" | "slug",
  value: string
): Promise<Record<string, unknown> | undefined> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return undefined;

    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "admin") return undefined;

    const admin = createAdminClient();
    if (!admin) return undefined;

    const { data: row } = await admin.from("listings").select("*").eq(column, value).maybeSingle();
    return row ?? undefined;
  } catch (err) {
    console.warn("[listings] getAdminBypassRow lookup failed:", err);
    return undefined;
  }
}

// Sep 8, 2026 technical-SEO pass (Section 23, "avoid duplicate Supabase
// requests"): wrapped in React's per-request cache() because the listing
// page's generateMetadata() and the page component itself both need the
// same listing — without this they'd each hit Supabase separately for
// every single page view.
export const getListingById = cache(async function getListingById(id: string): Promise<Listing | undefined> {
  try {
    const supabase = await createClient();
    if (!supabase) return getMockListingById(id);

    const { data: row, error } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
    if (row) return await hydrateListingRow(supabase, row);
    if (error) console.warn("[listings] getListingById falling back to mock data:", error.message);

    const adminRow = await getAdminBypassRow(supabase, "id", id);
    if (adminRow) return await hydrateListingRow(supabase, adminRow);

    return getMockListingById(id);
  } catch (err) {
    console.warn("[listings] getListingById falling back to mock data (unexpected error):", err);
    return getMockListingById(id);
  }
});

// Sep 16, 2026 ("listing er url business name e hobe"): the public listing
// page now resolves by this human-readable slug instead of the raw UUID —
// see src/app/listing/[slug]/page.tsx, which falls back to getListingById()
// (and a redirect to the canonical slug URL) for an old bare-UUID link.
export const getListingBySlug = cache(async function getListingBySlug(slug: string): Promise<Listing | undefined> {
  try {
    const supabase = await createClient();
    if (!supabase) return getMockListingBySlug(slug);

    const { data: row, error } = await supabase.from("listings").select("*").eq("slug", slug).maybeSingle();
    if (row) return await hydrateListingRow(supabase, row);
    if (error) console.warn("[listings] getListingBySlug falling back to mock data:", error.message);

    const adminRow = await getAdminBypassRow(supabase, "slug", slug);
    if (adminRow) return await hydrateListingRow(supabase, adminRow);

    return getMockListingBySlug(slug);
  } catch (err) {
    console.warn("[listings] getListingBySlug falling back to mock data (unexpected error):", err);
    return getMockListingBySlug(slug);
  }
});

// Nov 28, 2026 (public seller profile, /seller/[id]): one seller's listings
// that are public on the marketplace (published or sold), newest first.
// Same shape and mapping as getPublishedListings(), but never falls back to
// mock data: an empty list is the honest answer for a seller with nothing
// listed.
export async function getSellerPublicListings(sellerId: string): Promise<Listing[]> {
  try {
    const supabase = await createClient();
    if (!supabase) return [];
    const { data: rows, error } = await supabase
      .from("listings")
      .select("*")
      .eq("seller_id", sellerId)
      .in("status", ["published", "sold"])
      .order("created_at", { ascending: false });
    if (error || !rows || rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const [{ data: seller }, { data: monthlyStats }, { data: socialStats }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", sellerId).maybeSingle(),
      supabase.from("listing_monthly_stats").select("*").in("listing_id", ids),
      supabase.from("listing_social_stats").select("*").in("listing_id", ids),
    ]);
    return rows.map((row) =>
      mapListing(row, CATEGORY_MAP[row.category_id]?.quickStats ?? [], {
        seller: seller ?? undefined,
        monthlyStats: (monthlyStats ?? []).filter((m) => m.listing_id === row.id),
        socialStats: (socialStats ?? []).filter((s) => s.listing_id === row.id),
      })
    );
  } catch (err) {
    console.warn("[listings] getSellerPublicListings failed:", err);
    return [];
  }
}

// Dec 23, 2026: live, real numbers for category SEO copy ("N listings from
// $X to $Y"). Same visibility rules as the marketplace grid.
export const getCategoryPriceStats = cache(async (categoryId: string): Promise<{ count: number; min: number; max: number; p25: number; p75: number } | null> => {
  try {
    const supabase = await createClient();
    if (!supabase) return null;
    let q = supabase.from("listings").select("price, discounted_price").limit(1000);
    q = applyCommonFilters(q, { ...DEFAULT_FILTERS, categoryIds: [categoryId] });
    const { data, error } = await q;
    if (error || !data?.length) return null;
    const prices = (data as Row[])
      .map((r) => Number(r.discounted_price ?? r.price))
      .filter((p) => Number.isFinite(p) && p > 0)
      .sort((a, b) => a - b);
    if (!prices.length) return { count: data.length, min: 0, max: 0, p25: 0, p75: 0 };
    const at = (f: number) => prices[Math.min(prices.length - 1, Math.max(0, Math.round(f * (prices.length - 1))))];
    return { count: data.length, min: prices[0], max: prices[prices.length - 1], p25: at(0.25), p75: at(0.75) };
  } catch {
    return null;
  }
});

// Dec 23, 2026 ("flippa er moto trending this month"): the categories
// whose listings had the most unique visitors in the last 30 days, from
// real listing_views rows. Aggregate counts only; nothing personal leaves
// the server.
export const getTrendingCategories = cache(async (limit = 5): Promise<{ id: string; name: string; visitors: number }[]> => {
  try {
    const admin = createAdminClient();
    if (!admin) return [];
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: views, error } = await admin
      .from("listing_views")
      .select("listing_id, visitor_key")
      .gte("viewed_at", since)
      .limit(50000);
    if (error || !views?.length) return [];
    const ids = [...new Set((views as Row[]).map((v) => v.listing_id))];
    const { data: rows } = await admin.from("listings").select("id, category_id").in("id", ids);
    const catOf = new Map<string, string>((rows as Row[] | null ?? []).map((r) => [r.id, r.category_id]));
    const visitors = new Map<string, Set<string>>();
    for (const v of views as Row[]) {
      const c = catOf.get(v.listing_id);
      if (!c || !CATEGORY_MAP[c]) continue;
      if (!visitors.has(c)) visitors.set(c, new Set());
      visitors.get(c)!.add(v.visitor_key ?? v.listing_id);
    }
    return [...visitors.entries()]
      .map(([id, s]) => ({ id, name: CATEGORY_MAP[id].name, visitors: s.size }))
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, limit);
  } catch {
    return [];
  }
});

// Dec 23, 2026: live counts for the Durqo Assistant ("koita website ache"),
// using the exact same visibility rules as the marketplace grid.
export const getMarketplaceRows = cache(async (): Promise<{ category_id: string; price: number | null; discounted_price: number | null }[] | null> => {
  try {
    const supabase = await createClient();
    if (!supabase) return null;
    let q = supabase.from("listings").select("category_id, price, discounted_price").limit(2000);
    q = applyCommonFilters(q, { ...DEFAULT_FILTERS });
    const { data, error } = await q;
    if (error || !data) return null;
    return data as { category_id: string; price: number | null; discounted_price: number | null }[];
  } catch {
    return null;
  }
});

// Dec 24, 2026 (homepage trust section, "akta review ache"): real reviews
// from completed Durqo deals. Same double-blind rule as the seller profile
// (shown once both sides reviewed, or 14 days after completion); hidden
// reviews never show. Reviewer names are shortened ("Najla T.").
export type HomeReview = { id: string; rating: number; comment: string; role: "buyer" | "seller"; name: string; country: string | null; listingTitle: string | null; createdAt: string };
export const getHomeReviews = cache(async (limit = 4): Promise<HomeReview[]> => {
  try {
    const admin = createAdminClient();
    if (!admin) return [];
    const { data: raw } = await admin
      .from("order_reviews")
      .select("id, order_id, reviewer_id, reviewer_role, rating, comment, created_at")
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    const rows = (raw ?? []).filter((r) => (r.comment as string | null)?.trim());
    if (!rows.length) return [];
    const orderIds = [...new Set(rows.map((r) => r.order_id as string))];
    const [{ data: sides }, { data: orders }] = await Promise.all([
      admin.from("order_reviews").select("order_id, reviewer_role").in("order_id", orderIds),
      admin.from("orders").select("id, listing_id, completed_at, status, buyer_id, seller_id").in("id", orderIds),
    ]);
    // Deals with Durqo's own admin account on either side are tests, not
    // customer deals, so their reviews never show on the homepage.
    const partyIds = [...new Set((orders ?? []).flatMap((o) => [o.buyer_id as string, o.seller_id as string]).filter(Boolean))];
    const { data: admins } = partyIds.length
      ? await admin.from("profiles").select("id").in("id", partyIds).eq("role", "admin")
      : { data: [] as { id: string }[] };
    const adminIds = new Set((admins ?? []).map((a) => a.id as string));
    const roles = new Map<string, Set<string>>();
    for (const s of sides ?? []) {
      const k = s.order_id as string;
      if (!roles.has(k)) roles.set(k, new Set());
      roles.get(k)!.add(s.reviewer_role as string);
    }
    const orderById = new Map((orders ?? []).map((o) => [o.id as string, o]));
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const shown = rows
      .filter((r) => {
        const o = orderById.get(r.order_id as string);
        if (!o || o.status !== "completed") return false;
        if (adminIds.has(o.buyer_id as string) || adminIds.has(o.seller_id as string) || adminIds.has(r.reviewer_id as string)) return false;
        if ((roles.get(r.order_id as string)?.size ?? 0) >= 2) return true;
        return !!o.completed_at && new Date(o.completed_at as string).getTime() < cutoff;
      })
      .slice(0, limit);
    if (!shown.length) return [];
    const reviewerIds = [...new Set(shown.map((r) => r.reviewer_id as string))];
    const listingIds = [...new Set(shown.map((r) => orderById.get(r.order_id as string)?.listing_id as string).filter(Boolean))];
    const [{ data: people }, { data: ls }] = await Promise.all([
      admin.from("profiles").select("id, full_name, country").in("id", reviewerIds),
      listingIds.length ? admin.from("listings").select("id, title").in("id", listingIds) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    ]);
    const personById = new Map((people ?? []).map((p) => [p.id as string, p]));
    const titleById = new Map((ls ?? []).map((l) => [l.id as string, l.title as string]));
    const short = (full: string | null | undefined, fallback: string) => {
      const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return fallback;
      return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
    };
    return shown.map((r) => {
      const who = personById.get(r.reviewer_id as string);
      const role = r.reviewer_role === "seller" ? "seller" : "buyer";
      return {
        id: r.id as string,
        rating: Number(r.rating) || 0,
        comment: (r.comment as string).trim(),
        role,
        name: short(who?.full_name as string | null, role === "seller" ? "Seller" : "Buyer"),
        country: (who?.country as string | null) ?? null,
        listingTitle: titleById.get(orderById.get(r.order_id as string)?.listing_id as string) ?? null,
        createdAt: r.created_at as string,
      };
    });
  } catch {
    return [];
  }
});
