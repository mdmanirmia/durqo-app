import { getMarketplaceListings, getPublishedListings, MarketplaceQueryResult } from "@/lib/data/listings.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveFeaturedListingIds } from "@/lib/featured";
import { Sparkles } from "lucide-react";
import { FEATURED_PAGE_SIZE } from "@/lib/featured-config";

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
import { MarketplaceFilters } from "@/lib/marketplace-filters";
import ListingCard from "@/components/ListingCard";
import ResultsToolbar from "@/components/buy/ResultsToolbar";
import MobileFilterControls from "@/components/buy/MobileFilterControls";
import FilterChipsRow from "@/components/buy/FilterChipsRow";
import ListingsTable from "@/components/buy/ListingsTable";
import EmptyState from "@/components/buy/EmptyState";
import ErrorState from "@/components/buy/ErrorState";
import Pagination from "@/components/buy/Pagination";

// The async data-fetching heart of /buy — rendered inside a keyed Suspense
// boundary (see page.tsx) so every filter/sort/page change re-suspends and
// shows ResultsSkeleton rather than silently swapping in new results (or,
// worse, flashing a false "no results" state mid-fetch).
//
// `data` is optional (Sep 8, 2026 technical-SEO pass): /buy/[category] needs
// the same listings both for this grid and for its CollectionPage/ItemList
// JSON-LD, so it fetches once and passes the result down here instead of
// this component re-querying Supabase a second time. /buy itself never
// passes `data`, so its behavior is unchanged.
export default async function MarketplaceMain({
  filters,
  data,
}: {
  filters: MarketplaceFilters;
  data?: MarketplaceQueryResult;
}) {
  const { listings: results, total, error } = data ?? (await getMarketplaceListings(filters));

  // Dec 21, 2026: paid Featured listings (src/lib/featured.ts) are shown in
  // their own row at the top of the first page, as long as no search,
  // price, age or income filter is set (a category filter still applies),
  // and get the Featured badge wherever they appear. On that first page
  // they're left out of the main grid so nothing shows twice.
  const admin = createAdminClient();
  const featuredIds = admin ? await getActiveFeaturedListingIds(admin).catch(() => [] as string[]) : [];
  const featuredIdSet = new Set(featuredIds);
  const narrowed =
    !!filters.q || filters.income !== "any" || filters.priceMin != null || filters.priceMax != null || filters.ageMin != null || filters.ageMax != null || filters.status === "sold";
  let featuredRow: Awaited<ReturnType<typeof getPublishedListings>> = [];
  if (featuredIds.length > 0 && filters.page <= 1 && !narrowed && !error) {
    const all = await getPublishedListings();
    featuredRow = featuredIds
      .map((id) => all.find((l) => l.id === id && l.status === "published"))
      .filter((l): l is (typeof all)[number] => Boolean(l))
      .filter((l) => filters.categoryIds.length === 0 || filters.categoryIds.includes(l.categoryId));
    // More than 6: a random 6 on each visit, so every Featured listing gets
    // its turn at the top (the rest still carry the badge in the grid).
    if (featuredRow.length > FEATURED_PAGE_SIZE) {
      featuredRow = shuffle(featuredRow).slice(0, FEATURED_PAGE_SIZE);
    }
  }
  const shownFeatured = new Set(featuredRow.map((l) => l.id));
  const listings = results.filter((l) => !shownFeatured.has(l.id));

  return (
    // min-w-0 keeps this grid item shrinkable below its content's min-content
    // width (CSS Grid's default `min-width: auto`) — without it a wide
    // descendant can inflate the whole [270px_1fr] grid track and cause
    // page-level horizontal scroll on narrow viewports.
    <div className="min-w-0">
      <div id="results-heading" className="scroll-mt-24">
        <ResultsToolbar total={total} />
      </div>
      <MobileFilterControls total={total} />
      <div className="mt-3 md:mt-3">
        <FilterChipsRow />
      </div>

      {featuredRow.length > 0 && (
        <section aria-label="Featured listings" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-ink">
            <Sparkles size={16} className="text-amber-500" aria-hidden />
            Featured listings
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {featuredRow.map((l) => (
              <ListingCard key={l.id} listing={l} featured />
            ))}
          </div>
        </section>
      )}

      <div className="mt-4">
        {error ? (
          <ErrorState />
        ) : listings.length === 0 && featuredRow.length === 0 ? (
          <EmptyState />
        ) : filters.view === "table" ? (
          <>
            <ListingsTable listings={listings} />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:hidden">
              {listings.map((l) => (
                <ListingCard key={l.id} listing={l} featured={featuredIdSet.has(l.id)} />
              ))}
            </div>
          </>
        ) : filters.sort === "recommended" && filters.income === "any" && filters.status === "available" ? (
          // Step 4 (Dec 26 2026): earning businesses first, then a separate
          // section for businesses that don't earn yet.
          (() => {
            const earning = listings.filter((l) => l.earning === "earning");
            const rest = listings.filter((l) => l.earning !== "earning");
            return (
              <>
                {earning.length > 0 && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {earning.map((l) => (
                      <ListingCard key={l.id} listing={l} featured={featuredIdSet.has(l.id)} />
                    ))}
                  </div>
                )}
                {rest.length > 0 && (earning.length > 0 || filters.page === 1) && (
                  <div className={`${earning.length ? "mt-10" : ""} mb-4 border-t border-rule pt-6`}>
                    <h3 className="text-lg font-semibold text-ink">Pre-revenue and early-stage businesses</h3>
                    <p className="mt-0.5 text-sm text-ink-soft">These don&rsquo;t report income yet. They can still be good buys for their product, audience or domain.</p>
                  </div>
                )}
                {rest.length > 0 && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {rest.map((l) => (
                      <ListingCard key={l.id} listing={l} featured={featuredIdSet.has(l.id)} />
                    ))}
                  </div>
                )}
              </>
            );
          })()
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} featured={featuredIdSet.has(l.id)} />
            ))}
          </div>
        )}
      </div>

      {!error && <Pagination total={total} />}
    </div>
  );
}
