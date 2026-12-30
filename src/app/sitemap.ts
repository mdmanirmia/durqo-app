import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIES } from "@/lib/categories";

const BASE_URL = "https://www.durqo.com";

// Section 16. Only canonical, indexable URLs — no login/register/account/
// dashboard/cart/checkout/wishlist/messages/search-result/filter/sort/
// draft/preview/rejected/private/API/non-canonical URLs. `lastModified`
// uses each listing's real `updated_at` column (never "now" for every URL) —
// see the code comment in src/lib/data/listings.server.ts's
// getSitemapListings() for the one caveat: nothing in this app writes to
// that column on an edit today, so it currently equals `created_at` for
// every row. That's still the real, honest database value, not a
// fabricated one; wiring listing edits to bump it is a separate,
// non-SEO change worth doing later.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/buy`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/sell`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/ways-to-buy`, lastModified: new Date("2026-12-30"), changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${BASE_URL}/buy-and-sell-digital-businesses-in-bdt`,
      // Sep 14, 2026: replaces /pay-in-taka (never itself in this sitemap —
      // see next.config.ts for the permanent redirect). lastModified is the
      // real date this page was published, not a placeholder.
      lastModified: new Date("2026-09-14"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/how-to-buy-a-website-in-bangladesh`,
      // Sep 22, 2026: real publish/last-revision date, not a placeholder —
      // matches this page's own Article JSON-LD dateModified.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/durqo-vs-motion-invest`,
      // Sep 22, 2026: new comparison/SEO page. lastModified matches this
      // page's own Article JSON-LD dateModified.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/how-to-sell-a-website-in-bangladesh`,
      // Sep 22, 2026: new keyword-targeted guide page, seller-side
      // counterpart to /how-to-buy-a-website-in-bangladesh. lastModified
      // matches this page's own Article JSON-LD dateModified.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/online-businesses-for-sale-in-bangladesh`,
      // Sep 22, 2026: new keyword-targeted category-hub page for
      // Bangladeshi buyers browsing across all 15+ categories.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/how-much-is-a-website-worth-in-bangladesh`,
      // Sep 22, 2026: new keyword-targeted valuation guide page.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/website-due-diligence-checklist-for-buyers`,
      // Sep 22, 2026: new keyword-targeted due-diligence checklist page.
      lastModified: new Date("2026-09-22"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/sell-your-online-business-bangladesh`,
      // Sep 27, 2026: Bangladesh seller-acquisition content page, the
      // landing destination for a Facebook/Instagram ad campaign - see
      // claude/bangladesh-seller-acquisition-page-and-ad-copy-addendum.md.
      // lastModified matches this page's own Article JSON-LD dateModified.
      lastModified: new Date("2026-09-27"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/durqo-bangladesh`,
      // Sep 30, 2026: standalone Bangladesh marketing/positioning page (the
      // "problems Bangladeshi buyers and sellers face, and Durqo's answer to
      // each" landing page) — see claude/durqo-bangladesh-marketing-page-
      // addendum.md. lastModified matches this page's own WebPage JSON-LD.
      lastModified: new Date("2026-09-30"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    { url: `${BASE_URL}/about`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${BASE_URL}/contact`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${BASE_URL}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const categoryEntries: MetadataRoute.Sitemap = CATEGORIES.map((c) => ({
    url: `${BASE_URL}/buy/${c.id}`,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  let listingEntries: MetadataRoute.Sitemap = [];
  try {
    const supabase = await createClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("listings")
        .select("slug, updated_at")
        .in("status", ["published", "sold"]);
      if (!error && data) {
        listingEntries = data.map((row: { slug: string; updated_at: string | null }) => ({
          url: `${BASE_URL}/listing/${row.slug}`,
          lastModified: row.updated_at ? new Date(row.updated_at) : undefined,
          changeFrequency: "weekly" as const,
          priority: 0.6,
        }));
      } else if (error) {
        console.warn("[sitemap] listings query failed, sitemap will omit listing URLs:", error.message);
      }
    }
  } catch (err) {
    console.warn("[sitemap] unexpected error building listing entries:", err);
  }

  return [...staticEntries, ...categoryEntries, ...listingEntries];
}
