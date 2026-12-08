import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck, LineChart, UserCheck, MessageSquare, ArrowRight, Lock, Wallet } from "lucide-react";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { getPublishedListings, getSellerAndBuyerCount } from "@/lib/data/listings.server";
import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";
import ListingCard from "@/components/ListingCard";
import HeroShowcase, { type ShowcaseSlide } from "@/components/home/HeroShowcase";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import DealTour from "@/components/home/DealTour";
import HomeFx from "@/components/home/HomeFx";
import { fmtUSD } from "@/lib/format";

// Sep 8, 2026 (technical SEO pass, Section 3): explicit homepage metadata
// rather than relying on the root layout's fallback title/description —
// this is the one page whose title must match the spec's exact string
// (a plain hyphen, not the layout's em dash), so it needs its own
// unconditional `metadata` export instead of the layout's `title.template`
// merging in. Visible content (the H1, Sep 16 2026: "Buy what's next. Sell
// what you've built.") is unchanged here — this only affects the <head>
// tag and the browser tab / link-preview text.
export const metadata: Metadata = {
  title: "Durqo - Buy and Sell Digital Businesses",
  description:
    "Discover reviewed websites, SaaS products, apps, e-commerce stores and other digital businesses for sale. Buy confidently or list your business on Durqo.",
  alternates: { canonical: "https://www.durqo.com/" },
  robots: { index: true, follow: true, "max-image-preview": "large" },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Durqo - Buy and Sell Digital Businesses",
    description: "Discover reviewed websites, SaaS products, apps, e-commerce stores and other digital businesses for sale.",
    url: "https://www.durqo.com/",
    images: [
      {
        url: "/og/durqo-home.jpg",
        width: 1200,
        height: 630,
        alt: "Durqo marketplace for buying and selling digital businesses",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Durqo - Buy and Sell Digital Businesses",
    description: "Discover reviewed digital businesses or list your business for sale on Durqo.",
    images: ["/og/durqo-home.jpg"],
  },
};

// Organization + WebSite JSON-LD (Section 13) — server-rendered on the
// homepage only, using only information that's already publicly visible
// elsewhere on the site: the support email appears on /contact, and the
// Facebook/Instagram links are the same official, already-live ones in the
// site footer. No private data, no invented fields. SearchAction points at
// /buy?q=..., which is a real, stable, crawlable URL
// (src/lib/marketplace-filters.ts reads the `q` param).
//
// Sep 14, 2026 (SEO fix): deliberately no `address` field. Durqo is an
// online marketplace with no physical storefront — declaring a
// schema.org PostalAddress here is exactly the kind of signal Google can
// use to auto-generate an unwanted "local business" Knowledge Panel /
// Business Profile entry (this is what produced the stray "Durqo Limited"
// / "Durqo Marketplace Inc." Google Maps listings that had to be manually
// removed). The correspondence address still appears as plain text on
// /contact — that's fine; it's the structured-data declaration of a
// physical place that caused the problem, not the address being visible
// on the page.
const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Durqo",
  url: "https://www.durqo.com",
  logo: "https://www.durqo.com/android-chrome-512x512.png",
  email: "support@durqo.com",
  sameAs: ["https://www.facebook.com/Durqo", "https://www.instagram.com/durqomarketplace/"],
};

const WEBSITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Durqo",
  url: "https://www.durqo.com",
  potentialAction: {
    "@type": "SearchAction",
    target: "https://www.durqo.com/buy?q={search_term_string}",
    "query-input": "required name=search_term_string",
  },
};

// Dec 8, 2026: small sans-serif section label (replaces the monospace,
// all-caps "— EYEBROW" labels that read as templated).
function SectionLabel({ children, onDark = false }: { children: React.ReactNode; onDark?: boolean }) {
  return <p className={`mb-3 text-sm font-semibold ${onDark ? "text-emerald-300" : "text-brand-hover"}`}>{children}</p>;
}

// Compact "$1.4M" style formatter for the stats bar — deliberately without
// a trailing "+" (unlike the design reference): rounding to one decimal
// already makes this an approximation, and adding "+" on top would imply
// "at least this much" when a listed value can just as easily round down.
function fmtCompactUSD(n: number): string {
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return "$" + (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return fmtUSD(n);
}

// A small number of hand-written, honest excerpts for specific listings
// whose full overview reads awkwardly once cut to two lines — keyed by
// title, and only ever used as an override of the real overview text, never
// invented content. Anything not in this map falls back to `excerpt()`
// below, which trims the listing's own real overview to a clean word
// boundary (with CSS line-clamp-2 kept as a defensive fallback in the JSX
// in case a browser renders the trimmed text wider than expected).
const SPOTLIGHT_EXCERPTS: Record<string, string> = {
  "PixelMind AI Design Studio": "AI-powered platform for creating on-brand marketing and social media assets.",
};

function excerpt(text: string, maxChars = 108): string {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

// The hero's review-process summary — one honest line describing Durqo's
// marketplace-wide policy (see CONFIDENCE below), rendered as a single
// nowrap line on wider screens and as an intentional 2-column grid (never
// a lone wrapped item) below that, per the Sep 6 2026 refinement pass.

// Oct 5, 2026 copy revision (mockup-matched redesign): titles/bodies
// rewritten to match the approved mockup. Every claim stays hedged to a
// real, available process rather than a completed-status guarantee —
// "Supported listings can display..." (not every listing has analytics
// connected; see the real GA-connect flow at
// /dashboard/seller/listings/ga-connect), and "Identity and payout
// verification help protect..." describes the real KYC + payout
// name-match checks (see /dashboard/seller/verification) without implying
// every seller has completed them.
// Oct 19, 2026: payment (buyer) and payout (seller) methods for the "Pay
// your way" strip. Brand colors are only used to tint the plain-text names.
const PAY_ROWS = [
  {
    title: "Buyers can pay with",
    items: [
      { name: "Card (Stripe)", color: "#635BFF" },
      { name: "Escrow.com", color: "#0B1324" },
      { name: "Bank transfer", color: "#0B1324" },
      { name: "bKash", color: "#E2136E" },
      { name: "Nagad", color: "#EC6C1F" },
      { name: "Rocket", color: "#8C3494" },
    ],
  },
  {
    title: "Sellers can withdraw to",
    items: [
      { name: "Bank account", color: "#0B1324" },
      { name: "PayPal", color: "#1D4E9E" },
      { name: "Wise", color: "#2F7A2F" },
      { name: "bKash", color: "#E2136E" },
      { name: "Nagad", color: "#EC6C1F" },
      { name: "Rocket", color: "#8C3494" },
    ],
  },
];

// Dec 8, 2026 ("text and other dekhe sohojei bujha jasse ai made"): the
// trust section now states concrete, checkable facts about how Durqo works
// (each one matches the real flow: listing review, Transfer Room opening
// only after verified payment, payout after buyer approval, ID
// verification, Google Analytics connect, on-site messages) instead of
// generic reassurance lines.
const CONFIDENCE = [
  {
    icon: ShieldCheck,
    title: "Every listing is reviewed",
    body: "Our team checks each listing for completeness and clarity before it goes live.",
  },
  {
    icon: Lock,
    title: "Handover starts after payment",
    body: "The Transfer Room opens only once the buyer's full payment is received and verified.",
  },
  {
    icon: Wallet,
    title: "Sellers are paid after approval",
    body: "The seller's payout becomes available when the buyer confirms everything was handed over.",
  },
  {
    icon: UserCheck,
    title: "ID-verified sellers",
    body: "Sellers can verify their identity with a passport, national ID, driving licence or birth certificate.",
  },
  {
    icon: LineChart,
    title: "Traffic from the source",
    body: "Sellers can connect Google Analytics, so traffic figures come directly from Google.",
  },
  {
    icon: MessageSquare,
    title: "Talk before you buy",
    body: "Message the seller on Durqo and keep every question and answer in one place.",
  },
];

// Sep 2026: the stats bar (Active listings / Listed value / Sellers & Buyers)
// and the featured spotlight below were silently going stale — `next build`
// was prerendering "/" as a fully static route (no `searchParams`/other
// dynamic API forced it dynamic the way `/buy` and `/listing/[slug]` already
// are), so every visitor saw whatever numbers existed at the last deploy
// until one of the handful of `revalidatePath("/")` calls elsewhere in the
// app happened to fire. Forcing this route dynamic makes it recompute from
// the live database on every request instead, matching `/buy` and
// `/listing/[slug]`'s existing behavior — the safer fix than trying to find
// and patch every mutation path that can change these counts.
export const dynamic = "force-dynamic";

// Listings shown first on the homepage (by slug), in this order.
const PINNED_HOME_SLUGS = ["leatherdot-bangladesh"];

export default async function Home() {
  const [listings, sellerAndBuyerCount] = await Promise.all([getPublishedListings(), getSellerAndBuyerCount()]);

  // "Businesses gaining attention" — Sep 16 2026 change ("jei gulor price or
  // profit sob theke beshi": show the listings whose price or profit is
  // highest, not just whichever 3 were published most recently). Ranked by
  // monthly profit first, since that's the stronger buyer-attention signal,
  // falling back to price when profit is tied or unrecorded (e.g. a bare
  // Domains listing) — same profit formula ListingCard/the hero spotlight
  // already use, so "Profit/mo" on these cards matches this ranking.
  const featuredProfit = (l: (typeof listings)[number]) => {
    const revenue = l.quickStats.monthly_income as number | undefined;
    if (revenue === undefined) return undefined;
    const expenseTotal = l.monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return l.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue;
  };
  // Nov 16, 2026 ("Home page e ei list ta first e rekhe other list dao"):
  // listings pinned to the front of both homepage lists (hero showcase and
  // "Businesses gaining attention"), as long as they're published and not
  // sold. Everything after them keeps the automatic ranking.
  const pinned = PINNED_HOME_SLUGS.map((slug) => listings.find((l) => l.slug === slug && l.status !== "sold")).filter(
    (l): l is (typeof listings)[number] => Boolean(l)
  );
  const pinnedIds = new Set(pinned.map((l) => l.id));
  const featured = [
    ...pinned,
    ...[...listings]
      .filter((l) => !pinnedIds.has(l.id))
      .sort((a, b) => {
        const profitDiff = (featuredProfit(b) ?? -1) - (featuredProfit(a) ?? -1);
        if (profitDiff !== 0) return profitDiff;
        return (b.discountedPrice ?? b.price) - (a.discountedPrice ?? a.price);
      }),
  ].slice(0, 3);

  // getPublishedListings() intentionally includes sold listings too (so
  // Sold badges/social proof can render on cards/tables sitewide — see that
  // function's own comment). But every stats-bar number below is meant to
  // describe the catalog a visitor can actually buy from right now, which
  // is exactly what /buy's default "Available" filter shows (Sep 2026: a
  // seller reported the homepage's "14 Active listings" not matching /buy's
  // "11 listings" — the gap was these 3 already-sold rows). So every count
  // and sum below is computed from `activeListings`, not the raw fetch —
  // "Active listings," per-category tallies, listed value, and verified
  // sellers all stay consistent with what /buy itself shows.
  const activeListings = listings.filter((l) => l.status !== "sold");

  // Real per-category counts, computed from the same active set as the
  // stats bar — no placeholder numbers, per the design brief, and no
  // "3 listings" tile that turns into 2 the moment you click through to
  // /buy's (published-only-by-default) category view.
  const categoryCounts = new Map<string, number>();
  for (const l of activeListings) {
    categoryCounts.set(l.categoryId, (categoryCounts.get(l.categoryId) ?? 0) + 1);
  }
  const totalListedValue = activeListings.reduce((sum, l) => sum + (l.discountedPrice ?? l.price), 0);

  // Categories sorted by how much real inventory they carry — both the
  // "Find your kind of opportunity" row (top 6) and the swap-in stat below
  // lean on this real ordering rather than a fixed/declared order.
  const categoriesByActivity = [...CATEGORIES].sort(
    (a, b) => (categoryCounts.get(b.id) ?? 0) - (categoryCounts.get(a.id) ?? 0)
  );
  const topCategories = categoriesByActivity.slice(0, 6);
  const activeCategoryCount = categoriesByActivity.filter((c) => (categoryCounts.get(c.id) ?? 0) > 0).length;

  // Stats-bar 4th slot: Sep 17 2026 change ("Eita hobe Active Sellers and
  // eitar value hobe marketplace e total seller er soman" — this tile
  // should read "Active Sellers" and its value should equal the
  // marketplace's total seller count). Replaced the old "Verified
  // sellers" tile (which only counted `is_verified = true` profiles, often
  // 0 since verification is opt-in) with a platform-wide registered-user
  // count, regardless of verification status or whether they have a live
  // listing yet — shown as-is, with no zero-count fallback, since it's now
  // an honest headline number rather than a rare-to-be-zero trust stat.
  //
  // Sep 21 2026 follow-up ("eitar name change kore Sellers & Buyers diba.
  // eita total buyer and seller er soman hobe" — rename the tile to
  // "Sellers & Buyers" and its value should equal the combined total of
  // buyers and sellers): swapped the seller-only count for
  // `sellerAndBuyerCount` (`getSellerAndBuyerCount()`, profiles.role in
  // ("buyer","seller")) and dropped the singular "Active Seller" form —
  // the combined total realistically never lands on exactly 1.
  const activeSellersStat = {
    value: String(sellerAndBuyerCount),
    label: "Sellers & Buyers",
  };

  // Featured opportunity (hero spotlight): Sep 16 2026 change ("emon list
  // dekhabe jeitar revenue growth sob theke beshi but not sold, or income
  // sob theke beshi but not sold" — never spotlight a listing that's
  // already sold; among the live ones, prefer whichever is growing
  // fastest, using the same real percentage from a listing's own recorded
  // monthly income history that the trend badge below computes). Falls
  // back to highest recorded income when no live listing has enough
  // monthly history yet to compute a growth trend, and to price only as a
  // last tiebreak so the pick stays deterministic.
  const liveListings = listings.filter((l) => l.status !== "sold");
  const spotlightGrowth = (l: (typeof listings)[number]) => {
    const series = l.monthlyStats.slice(-12).map((m) => m.income).filter((v): v is number => typeof v === "number");
    return series.length >= 2 && series[0] > 0 ? (series[series.length - 1] - series[0]) / series[0] : undefined;
  };
  const spotlightIncome = (l: (typeof listings)[number]) => {
    const income = l.quickStats.monthly_income;
    return typeof income === "number" && income > 0 ? income : undefined;
  };
  const spotlightPool = liveListings.length > 0 ? liveListings : listings;
  const rankedSpotlight = [...spotlightPool].sort((a, b) => {
    const growthDiff = (spotlightGrowth(b) ?? -Infinity) - (spotlightGrowth(a) ?? -Infinity);
    if (growthDiff !== 0) return growthDiff;
    const incomeDiff = (spotlightIncome(b) ?? -Infinity) - (spotlightIncome(a) ?? -Infinity);
    if (incomeDiff !== 0) return incomeDiff;
    return (b.discountedPrice ?? b.price) - (a.discountedPrice ?? a.price);
  });

  // Oct 19, 2026: the hero now rotates through the top 4 of this same
  // ranking (HeroShowcase) instead of showing only the first. Each slide's
  // numbers use the exact formulas the single spotlight used: profit =
  // revenue minus listed monthly expenses; the trend percentage compares the
  // first and latest of the last 12 recorded months and only appears with at
  // least two real data points; "Last 12 months" only when ~a year of
  // history really exists.
  // Dec 8, 2026 professional pass: the hero carousel only rotates through
  // listings that are genuinely profitable (at least $500/mo revenue and a
  // positive monthly profit), so the first thing a visitor sees isn't a
  // $9/mo or loss-making listing. Pinned listings always stay; if nothing
  // qualifies, it falls back to the full ranking as before.
  const showcaseQualifies = (l: (typeof listings)[number]) => {
    const revenue = (l.quickStats.monthly_income as number | undefined) ?? 0;
    const profit = featuredProfit(l) ?? 0;
    return revenue >= 500 && profit > 0;
  };
  const qualifiedSpotlight = rankedSpotlight.filter((l) => !pinnedIds.has(l.id) && showcaseQualifies(l));
  const showcasePool = [
    ...pinned,
    ...(qualifiedSpotlight.length > 0 ? qualifiedSpotlight : rankedSpotlight.filter((l) => !pinnedIds.has(l.id))),
  ];
  const showcaseSlides: ShowcaseSlide[] = showcasePool.slice(0, 4).map((l) => {
    const revenue = (l.quickStats.monthly_income as number | undefined) ?? 0;
    const expenseTotal = l.monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const series = l.monthlyStats
      .slice(-12)
      .map((m) => m.income)
      .filter((v): v is number => typeof v === "number");
    const trendPercent =
      series.length >= 2 && series[0] > 0 ? Math.round(((series[series.length - 1] - series[0]) / series[0]) * 100) : null;
    return {
      id: l.id,
      slug: l.slug,
      title: l.title,
      categoryId: l.categoryId,
      isVerified: Boolean(l.isVerified),
      categoryName: CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId,
      description: SPOTLIGHT_EXCERPTS[l.title] ?? excerpt(l.overview || "Not disclosed"),
      revenue,
      profit: l.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue,
      ageLabel: l.businessAgeYears ? `${l.businessAgeYears} ${l.businessAgeYears <= 1 ? "Year" : "Years"}` : "New",
      price: l.discountedPrice ?? l.price,
      trendPercent,
      periodLabel: series.length >= 10 ? "Last 12 months" : "Recorded history",
      sparkPoints: series.slice(-8),
    };
  });

  // Sep 6 2026: "Business types" used to be CATEGORIES.length (every category
  // the app supports in code, currently 16) regardless of whether any of
  // them actually had real listings — which read as inflated/misleading on
  // a catalog where only Websites and E-commerce have real inventory so far.
  // Switched to activeCategoryCount (computed above, same real per-category
  // tallies the "Find your kind of opportunity" row already uses), so this
  // number honestly reflects how many categories a visitor can actually buy
  // from right now, and grows on its own as more categories get listings.
  const heroStats = [
    { value: String(activeListings.length), label: "Businesses for sale" },
    { value: fmtCompactUSD(totalListedValue), label: "Total asking price" },
    { value: String(activeCategoryCount), label: "Categories with listings" },
    { value: activeSellersStat.value, label: "Registered buyers and sellers" },
  ];

  return (
    <main className="home-v2">
      {/* Structured data only — no visible output. See Section 13. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(WEBSITE_JSON_LD) }}
      />

      <HomeFx />

      {/* HERO — Dec 8, 2026 professional pass: deep navy, plain confident
          copy, no word-by-word animation or decorative spinners; the live
          marketplace numbers sit along the bottom of the hero. */}
      <section className="hbg-hero-navy relative overflow-hidden pb-10 pt-14 sm:pb-12 sm:pt-20">
        <Container className="relative">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <div>
              <h1 className="text-4xl leading-[1.08] text-white sm:text-[3.4rem]">
                Buy and sell online businesses.
                <span className="mt-1 block text-emerald-400">Pay in dollars or taka.</span>
              </h1>

              <p className="mt-6 max-w-[54ch] text-lg leading-relaxed text-white/70">
                Websites, SaaS, e-commerce stores and apps for sale, with monthly revenue and profit shown on every
                listing. Pay by card or Escrow.com, or in taka with bKash, Nagad, Rocket or bank transfer.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="/buy" size="lg" className="w-full sm:w-auto">
                  Browse businesses for sale
                  <ArrowRight size={16} />
                </Button>
                <Button href="/sell" variant="on-dark" size="lg" className="w-full sm:w-auto">
                  Sell your business
                </Button>
              </div>

              <ul className="mt-8 grid gap-2.5 text-sm text-white/65 sm:grid-cols-3 sm:gap-4">
                {[
                  { icon: ShieldCheck, text: "Listings reviewed before going live" },
                  { icon: Lock, text: "Seller paid after you approve the handover" },
                  { icon: Wallet, text: "Withdraw to bKash, bank or PayPal" },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-start gap-2">
                    <Icon size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative">
              {showcaseSlides.length > 0 ? (
                <div className="relative lg:pr-5 lg:pt-4">
                  <HeroShowcase slides={showcaseSlides} />
                </div>
              ) : (
                <div className="relative rounded-2xl border border-dashed border-white/20 p-10 text-center text-sm text-white/60">
                  New listings are on their way. Check back soon.
                </div>
              )}
            </div>
          </div>

          <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-white/10 pt-8 sm:grid-cols-4">
            {heroStats.map((st) => (
              <div key={st.label}>
                <dt className="sr-only">{st.label}</dt>
                <dd className="mono text-2xl font-semibold text-white sm:text-3xl">{st.value}</dd>
                <dd className="mt-1 text-sm text-white/55">{st.label}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      {/* CATEGORIES */}
      <section className="bg-paper py-14 sm:py-16">
        <Container>
          <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl sm:text-3xl">Browse by category</h2>
            <Link href="/buy" className="flex items-center gap-1.5 text-sm font-semibold text-brand-hover hover:text-brand-strong">
              See all categories
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {topCategories.map((c) => {
              const Icon = CATEGORY_ICONS[c.id];
              const count = categoryCounts.get(c.id) ?? 0;
              return (
                <Link
                  key={c.id}
                  href={`/buy/${c.id}`}
                  className="group flex flex-col gap-3 rounded-xl border border-rule bg-paper p-4 transition hover:border-ink/25 hover:shadow-[0_8px_24px_-16px_rgba(15,23,41,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                >
                  <Icon size={20} className="text-ink-soft transition group-hover:text-brand" />
                  <span>
                    <span className="block text-sm font-semibold text-ink">{c.name}</span>
                    <span className="mt-0.5 block text-xs text-ink-faint">
                      {count > 0 ? `${count} for sale` : "Coming soon"}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      {/* FEATURED LISTINGS */}
      <section className="bg-paper-sunk py-14 sm:py-16">
        <Container>
          <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl">Businesses for sale</h2>
              <p className="mt-2 max-w-[60ch] text-[0.95rem] leading-relaxed text-ink-soft">
                A few of the businesses listed on Durqo right now.
              </p>
            </div>
            <Button href="/buy" variant="secondary" className="min-h-11">
              See all listings
              <ArrowRight size={15} />
            </Button>
          </div>
          {featured.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-rule-strong py-16 text-center text-sm text-ink-faint">
              No listings are published yet.
            </p>
          )}
        </Container>
      </section>

      {/* FOR BUYERS / FOR SELLERS */}
      <section className="bg-paper py-14 sm:py-16">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <div data-reveal className="rounded-2xl bg-[#0B1324] p-7 sm:p-9">
              <SectionLabel onDark>For buyers</SectionLabel>
              <h3 className="text-2xl text-white sm:text-[1.9rem] sm:leading-tight">See the numbers before you buy.</h3>
              <p className="mt-4 max-w-[48ch] leading-relaxed text-white/70">
                Every listing shows monthly revenue, profit and how long the business has been running, with proof
                screenshots from the seller. Some sellers connect Google Analytics, so traffic comes straight from
                Google. You can message the seller with any questions first.
              </p>
              <Button href="/buy" size="lg" className="mt-7">
                Browse businesses
                <ArrowRight size={16} />
              </Button>
            </div>

            <div data-reveal className="rounded-2xl border border-rule bg-brand-soft p-7 sm:p-9">
              <SectionLabel>For sellers</SectionLabel>
              <h3 className="text-2xl text-ink sm:text-[1.9rem] sm:leading-tight">List for free. Pay only when it sells.</h3>
              <p className="mt-4 max-w-[48ch] leading-relaxed text-ink-soft">
                Start with a free valuation, then publish your listing at no cost. Our success fee starts at{" "}
                {fmtRate(SUCCESS_FEE_TIERS[0].rate)} and is charged only when the sale completes. Withdraw your
                earnings to a bank account, bKash, Nagad, Rocket, PayPal or Wise.
              </p>
              <Button href="/valuation" size="lg" className="mt-7">
                Get a free valuation
                <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        </Container>
      </section>

      {/* HOW IT WORKS — same #how-it-works anchor the header nav links to. */}
      <section id="how-it-works" className="scroll-mt-20 bg-paper-sunk py-16 sm:py-20">
        <Container>
          <div data-reveal className="mb-10 max-w-[60ch] sm:mb-12">
            <h2 className="text-2xl sm:text-3xl">How a sale works</h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
              Five steps, from finding a business to the seller getting paid.
            </p>
          </div>
          <div data-reveal>
            <DealTour />
          </div>
        </Container>
      </section>

      {/* TRUST */}
      <section className="bg-[#0B1324] py-16 sm:py-20">
        <Container>
          <div data-reveal className="mb-10 max-w-[60ch]">
            <h2 className="text-2xl text-white sm:text-3xl">How we protect buyers and sellers</h2>
            <p className="mt-3 text-[0.95rem] leading-relaxed text-white/65">
              What we check before a listing goes live, and how the money moves during a sale.
            </p>
          </div>
          <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {CONFIDENCE.map(({ icon: Icon, title, body }) => (
              <div key={title} data-reveal className="border-t border-white/10 pt-6">
                <Icon size={22} strokeWidth={1.75} className="text-emerald-400" />
                <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/60">{body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* PAYMENT AND PAYOUT METHODS — methods the marketplace actually
          supports today (see /payments and /seller-payouts). */}
      <section className="bg-paper py-12 sm:py-14">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            {PAY_ROWS.map((row) => (
              <div key={row.title} data-reveal className="rounded-2xl border border-rule p-6 sm:p-7">
                <h3 className="text-lg font-semibold text-ink">{row.title}</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {row.items.map((m) => (
                    <span
                      key={m.name}
                      style={{ color: m.color }}
                      className="rounded-lg border border-rule bg-paper-raised px-3 py-1.5 text-sm font-semibold"
                    >
                      {m.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* FINAL CTA */}
      <section className="bg-paper pb-14 pt-2 sm:pb-20">
        <Container>
          <div data-reveal className="rounded-2xl bg-[#0B1324] px-6 py-12 text-center sm:px-10 sm:py-16">
            <h2 className="text-2xl text-white sm:text-[2.25rem]">Buying or selling an online business?</h2>
            <p className="mx-auto mt-4 max-w-[52ch] text-white/65">
              See what&rsquo;s for sale today, or get a free valuation for the business you want to sell.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button href="/buy" size="lg" className="w-full sm:w-auto">
                Browse businesses for sale
                <ArrowRight size={16} />
              </Button>
              <Button href="/valuation" variant="on-dark" size="lg" className="w-full sm:w-auto">
                Get a free valuation
              </Button>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
