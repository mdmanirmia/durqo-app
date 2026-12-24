import Link from "next/link";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import {
  ShieldCheck,
  LineChart,
  UserCheck,
  MessageSquare,
  ArrowRight,
  CheckCircle2,
  Check,
  Package,
  Coins,
  LayoutGrid,
  Users,
  Search,
  TrendingUp,
  Wallet,
  Lock,
  BadgeCheck,
  Star,
} from "lucide-react";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { CATEGORY_ACCENTS } from "@/lib/category-accents";
import { getPublishedListings, getSellerAndBuyerCount, getTrendingCategories, getHomeReviews } from "@/lib/data/listings.server";
import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";
import ListingCard from "@/components/ListingCard";
import FeaturedPager from "@/components/home/FeaturedPager";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveFeaturedListingIds } from "@/lib/featured";
import { FEATURED_PAGE_SIZE } from "@/lib/featured-config";
import HeroShowcase, { type ShowcaseSlide } from "@/components/home/HeroShowcase";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import CountUp from "@/components/CountUp";
import DealTour from "@/components/home/DealTour";
import MouseGlow from "@/components/home/MouseGlow";
import HomeFx from "@/components/home/HomeFx";
import { fmtUSD } from "@/lib/format";
import { PAYMENT_BADGES } from "@/components/payment-badges";
import { stripOverviewMarkup } from "@/lib/overview-format";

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

// Small dash-prefixed eyebrow used throughout this redesign (Sep 6 2026),
// distinct from the shared pill-style `.eyebrow` class (globals.css) that
// SectionHeader still renders elsewhere in the app (e.g. /about) — kept as
// a local, page-scoped helper rather than changing that shared component/
// class, so no other page's heading style shifts as a side effect.
// Oct 19, 2026 ("home page ta aro dynamic and motion design"): inline CSS
// custom properties for the homepage motion in globals.css. enterDelay()
// staggers the hero's on-load fade-up (.dq-enter); revealDelay() staggers
// scroll reveals ([data-reveal]) across items in a row.
function enterDelay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}
function revealDelay(ms: number): CSSProperties {
  return { "--reveal-delay": `${ms}ms` } as CSSProperties;
}

function DashEyebrow({
  children,
  onDark = false,
  center = false,
}: {
  children: React.ReactNode;
  onDark?: boolean;
  center?: boolean;
}) {
  return (
    <p
      className={`mb-3 flex items-center gap-2.5 text-sm font-semibold ${
        onDark ? "text-emerald-300" : "text-brand-hover"
      } ${center ? "justify-center" : ""}`}
    >
      {children}
    </p>
  );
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
    label: "For buyers",
    title: "Pay the way that suits you",
    items: [
      { name: "Stripe", color: "#635BFF" },
      { name: "Escrow.com", color: "#0B1324" },
      { name: "Bank", color: "#0B1324" },
      { name: "bKash", color: "#E2136E" },
      { name: "Nagad", color: "#EC6C1F" },
      { name: "Rocket", color: "#8C3494" },
    ],
  },
  {
    label: "For sellers",
    title: "Withdraw your earnings, your way",
    items: [
      { name: "Bank", color: "#0B1324" },
      { name: "PayPal", color: "#1D4E9E" },
      { name: "Wise", color: "#2F7A2F" },
      { name: "bKash", color: "#E2136E" },
      { name: "Nagad", color: "#EC6C1F" },
      { name: "Rocket", color: "#8C3494" },
    ],
  },
];

const CONFIDENCE = [
  { icon: ShieldCheck, title: "Listing review", body: "Listings are reviewed for completeness, clarity and compliance before publication." },
  { icon: UserCheck, title: "Seller verification", body: "Identity and payout verification help protect seller accounts and withdrawals." },
  { icon: LineChart, title: "Connected performance data", body: "Supported listings can display data verified through connected analytics sources." },
  { icon: MessageSquare, title: "Private communication", body: "Buyers and sellers can ask questions and keep important deal discussions connected to Durqo." },
];

// The assurance panel's bottom row deliberately says "Identity verification"
// (the available process) rather than "Seller verified" (a completed-status
// claim) — this is a general marketing panel, not scoped to any one logged-in
// seller's actual verification status, so it must never imply every seller
// on the marketplace already carries a Verified badge.
const REVIEW_STANDARD_ITEMS = ["Listings reviewed", "Identity verification", "Connected data"];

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

// Hero headline words: each rises out of a soft blur in turn (.dq-word).

// Dec 23, 2026 hero v4 (owner picked option 3, "main title ta change koro.
// valo kisu dao"): a Flippa-style quote card above a complete-sentence title.
function HeroIntro() {
  return (
    <>
      <div className="dq-enter mb-7 inline-flex max-w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.05] py-2.5 pl-3 pr-5 backdrop-blur" style={enterDelay(0)}>
        <span className="h-7 w-1 shrink-0 rounded-full bg-gradient-to-b from-emerald-300 to-emerald-500" aria-hidden />
        <span className="text-[0.98rem] font-medium italic text-white/85">&ldquo;Don&rsquo;t start from zero. Buy what&rsquo;s already working.&rdquo;</span>
      </div>
      {/* Always exactly two lines ("2 line e sob likhte hobe"): each line is
          kept whole and the size follows the column width. */}
      {/* Flippa-type title ("ei type hole valo hoi", owner's screenshot of
          "Great Founders Deserve Great Exits."): Title Case, all white, a wide
          geometric font, exactly two lines. */}
      <h1
        className="whitespace-nowrap text-[min(3.2rem,5.85cqi)] font-bold leading-[1.16] tracking-[-0.02em] text-white"
        style={{ fontFamily: '"Montserrat Variable", "Montserrat", sans-serif' }}
      >
        <HeadlineWords words={["The", "Marketplace", "to", "Buy", "and", "Sell"]} start={90} />
        <br />
        <HeadlineWords words={["Online", "Businesses"]} start={520} />{" "}
        {/* "aro jorale vabe" (owner keeps the wording): the promise word is
            set apart in green with the hand-drawn underline. */}
        <span className="relative inline-block text-emerald-400">
          <HeadlineWords words={["Safely."]} start={700} />
          <svg
            viewBox="0 0 300 12"
            preserveAspectRatio="none"
            className="dq-underline pointer-events-none absolute -bottom-1.5 left-0 h-2.5 w-[96%] text-emerald-400/70"
            fill="none"
            aria-hidden
          >
            <path d="M2 8 C 60 2, 140 2, 200 6 S 280 10, 298 4" stroke="currentColor" strokeWidth="4" strokeLinecap="round" pathLength={1} />
          </svg>
        </span>
      </h1>
      <p className="dq-enter mt-6 max-w-[52ch] text-lg leading-relaxed text-white/75" style={enterDelay(180)}>
        <strong className="font-semibold text-white">Buy and sell websites, SaaS, apps and others.</strong> Every
        listing is reviewed before it goes live, and the seller is paid only after you confirm the handover.
      </p>
    </>
  );
}

function HeadlineWords({ words, start }: { words: string[]; start: number }) {
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className="dq-word" style={{ "--d": `${start + i * 80}ms` } as CSSProperties}>
            {w}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </>
  );
}

function shuffleList<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Dec 21, 2026: the free listings always shown in the homepage's Featured
// listings section, in this order (see where `featured` is built below).
const HOUSE_FEATURED_SLUGS = [
  "leatherdot-bangladesh",
  "forway-services",
  "sons-of-appalachia-season",
  "delta-executor",
  "creatorpilotai",
  "vexora-all-in-one-saas-platform",
];

// Listings shown first on the homepage (by slug), in this order.
const PINNED_HOME_SLUGS = [
  "leatherdot-bangladesh",
  // Dec 15, 2026: shown 2nd and 3rd on the homepage.
  "forway-services",
  "sons-of-appalachia-season",
];

export default async function Home() {
  const featuredAdmin = createAdminClient();
  const [listings, sellerAndBuyerCount, paidFeaturedIds, trending, homeReviews] = await Promise.all([
    getPublishedListings(),
    getSellerAndBuyerCount(),
    featuredAdmin ? getActiveFeaturedListingIds(featuredAdmin).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    getTrendingCategories(4),
    getHomeReviews(3),
  ]);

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
  // Dec 21, 2026: paid Featured listings (src/lib/featured.ts) come first,
  // all of them, 6 per page (FeaturedPager). When fewer than 6 are paid,
  // the first page is filled with the pinned and auto-ranked listings.
  // Dec 21, 2026 ("same payment korle ekek somoi ekek rokom dekhano valo
  // jeno sobai featured e jaiga pai"): every seller pays the same, so the
  // order is shuffled on each visit and everyone takes turns on page 1.
  const paidFeatured = shuffleList(
    paidFeaturedIds
      .map((id) => listings.find((l) => l.id === id && l.status === "published"))
      .filter((l): l is (typeof listings)[number] => Boolean(l))
  );
  const pinnedIds = new Set(pinned.map((l) => l.id));
  const paidFeaturedIdSet = new Set(paidFeatured.map((l) => l.id));
  // Dec 21, 2026 ("home page e jei gulo ache oi gulo featured e rakhba ...
  // jokhon jei pay kore feature korba last er dik theke akta akta kore bad
  // diba"): the 6 listings that were on the homepage are kept in Featured
  // listings at all times, in this order. Each paid listing takes one of
  // their places, dropping them from the end. If one of them is sold or
  // unpublished, the next auto-ranked listing fills the gap. Every card in
  // this section shows the Featured badge, house picks included (owner:
  // "Featured Batch toh dekhassena"); on the marketplace only paid ones do.
  const houseFeatured = HOUSE_FEATURED_SLUGS.map((slug) =>
    listings.find((l) => l.slug === slug && l.status === "published" && !paidFeaturedIdSet.has(l.id))
  ).filter((l): l is (typeof listings)[number] => Boolean(l));
  const usedIds = new Set([...paidFeaturedIdSet, ...houseFeatured.map((l) => l.id)]);
  const autoFill = [...listings]
    .filter((l) => !usedIds.has(l.id) && l.status === "published")
    .sort((a, b) => {
      const profitDiff = (featuredProfit(b) ?? -1) - (featuredProfit(a) ?? -1);
      if (profitDiff !== 0) return profitDiff;
      return (b.discountedPrice ?? b.price) - (a.discountedPrice ?? a.price);
    });
  const fillers = [...houseFeatured, ...autoFill];
  const featured = [...paidFeatured, ...fillers.slice(0, Math.max(0, FEATURED_PAGE_SIZE - paidFeatured.length))];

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
  const showcaseSlides: ShowcaseSlide[] = [...pinned, ...rankedSpotlight.filter((l) => !pinnedIds.has(l.id))].slice(0, 4).map((l) => {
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
      description: SPOTLIGHT_EXCERPTS[l.title] ?? excerpt(l.overview ? stripOverviewMarkup(l.overview) : "Not disclosed"),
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
  const statsBar = [
    { icon: Package, value: String(activeListings.length), label: "Active listings" },
    { icon: Coins, value: fmtCompactUSD(totalListedValue), label: "Listed value" },
    { icon: LayoutGrid, value: String(activeCategoryCount), label: "Business types" },
    { icon: Users, value: activeSellersStat.value, label: activeSellersStat.label },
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

      {/* HERO — Dec 23, 2026 ("eder ei part er design ta onek sundor", about
          Acquire.com's dark hero): now a dark navy hero in Durqo's own navy
          and green, with the live listing card floating on the right. */}
      <section className="hbg-hero hbg-hero-dark relative overflow-hidden -mt-[72px] pb-14 pt-[8rem] sm:pb-24 sm:pt-[10.5rem]">
        <div
          className="dq-glow pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand/10 blur-3xl"
          aria-hidden
          data-parallax="0.25"
        />
        <Container className="relative">
          {/* Dec 22, 2026 ("Mobile friendly mone hoi venge geche"): a listing
              description with one 86-character unbroken word made this grid
              wider than the phone screen. Columns can now shrink (minmax 0)
              and long words wrap. */}
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
            <div className="@container min-w-0">
              <HeroIntro />

              {/* Dec 23, 2026: Flippa-style search right in the hero; plain
                  GET to /buy?q=, the marketplace's own search parameter. */}
              <form action="/buy" method="get" role="search" className="dq-enter mt-7 flex max-w-[34rem] gap-2" style={enterDelay(230)}>
                <div className="relative min-w-0 flex-1">
                  <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden />
                  <input
                    type="search"
                    name="q"
                    placeholder="Search businesses for sale"
                    aria-label="Search businesses for sale"
                    className="h-12 w-full rounded-lg border border-white/15 bg-white pl-10 pr-3 text-sm text-ink placeholder:text-ink-faint focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/40"
                  />
                </div>
                <button type="submit" className="h-12 shrink-0 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">
                  Search
                </button>
              </form>

              {/* Dec 23, 2026: Flippa-style "Trending this month" under the
                  search, from real listing views in the last 30 days. */}
              {trending.length > 0 && (
                <div className="dq-enter mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm" style={enterDelay(250)}>
                  <span className="flex items-center gap-1 font-medium text-white/60">
                    <TrendingUp size={14} className="text-emerald-400" aria-hidden />
                    Trending this month:
                  </span>
                  {trending.map((t) => (
                    <Link
                      key={t.id}
                      href={`/buy/${t.id}`}
                      className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[0.8rem] text-white/80 transition-colors hover:border-emerald-400 hover:text-white"
                    >
                      {t.name}
                    </Link>
                  ))}
                </div>
              )}

              <div className="dq-enter mt-6 flex flex-wrap gap-3" style={enterDelay(270)}>
                <Button href="/buy" size="lg" className="dq-shine w-full sm:w-auto">
                  Explore businesses
                  <ArrowRight size={16} />
                </Button>
                <Button href="/sell" variant="secondary" size="lg" className="w-full border-white/25 bg-white/5 text-white hover:border-emerald-400 hover:bg-white/10 sm:w-auto">
                  Sell your business
                </Button>
              </div>

              <div className="dq-enter mt-8 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-white/10 pt-6" style={enterDelay(360)}>
                {["Verified Listings", "Clear performance data", "Transfer Room"].map((label) => (
                  <span key={label} className="flex items-center gap-1.5 text-sm text-white/75">
                    <CheckCircle2 size={15} className="text-emerald-400" />
                    {label}
                  </span>
                ))}
              </div>

              {/* Dec 22, 2026 (design comparison with Flippa/Acquire): real
                  trust signals only, the same payment options the footer
                  lists, no invented numbers. */}
              <div className="dq-enter mt-5" style={enterDelay(420)}>
                <p className="mb-2 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white/45">Ways to pay</p>
                <div className="flex flex-wrap items-center gap-1.5">
                {PAYMENT_BADGES.map(({ icon: Icon, label, iconClassName }) => (
                  <span
                    key={label}
                    className="flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-white/75"
                  >
                    <Icon size={13} className={iconClassName} />
                    {label}
                  </span>
                ))}
                </div>
              </div>
            </div>

            {/* Featured opportunity — loaded live from the same fetch as
                the rest of the page; the two small badges below are real
                data too (a computed revenue trend, and this marketplace's
                actual review/verification process) rather than decorative
                marketing numbers. */}
            <div className="relative min-w-0">
              <div
                className="dq-glow pointer-events-none absolute -right-10 -top-10 h-64 w-64 rounded-full bg-brand/10 blur-3xl sm:h-72 sm:w-72"
                aria-hidden
                data-parallax="-0.12"
              />
              <svg
                className="dq-spin-slow pointer-events-none absolute -right-6 -top-6 hidden h-40 w-40 text-brand/20 sm:block"
                data-parallax="-0.2"
                viewBox="0 0 100 100"
                fill="none"
                aria-hidden
              >
                <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 6" />
              </svg>

              {showcaseSlides.length > 0 ? (
                <div className="dq-enter relative lg:pr-5 lg:pt-4" style={enterDelay(220)}>
                  <HeroShowcase slides={showcaseSlides} />

                </div>
              ) : (
                <div className="relative rounded-2xl border border-dashed border-white/20 bg-white/5 p-10 text-center text-sm text-white/60">
                  New listings are on their way. Check back soon.
                </div>
              )}
            </div>
          </div>
        </Container>
      </section>

      {/* CATEGORY TICKER — Oct 19, 2026 motion pass: every category the
          marketplace supports, scrolling continuously (pauses on hover; off
          entirely for reduced motion). The list is rendered twice so the
          loop is seamless; the second copy is hidden from screen readers. */}
      <section className="hbg-ribbon border-b border-rule py-4" aria-label="Business categories on Durqo">
        <div className="dq-marquee-wrap overflow-hidden">
          <div className="dq-marquee flex w-max">
            {[0, 1].map((copy) => (
              <ul key={copy} className="flex shrink-0 items-center gap-3 pr-3" aria-hidden={copy === 1 ? true : undefined}>
                {CATEGORIES.map((c) => {
                  const Icon = CATEGORY_ICONS[c.id];
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/buy/${c.id}`}
                        tabIndex={copy === 1 ? -1 : undefined}
                        className="flex items-center gap-2 whitespace-nowrap rounded-full border border-rule bg-paper px-4 py-2 text-sm font-medium text-ink-soft transition-colors hover:border-brand hover:text-ink"
                      >
                        {Icon && <Icon size={15} className="text-brand" aria-hidden />}
                        {c.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
        </div>
      </section>

      {/* BUYER PROTECTION + REAL REVIEWS. Dec 24, 2026 (trust, after comparing
          with Flippa / Acquire / Empire Flippers): how the money is protected,
          in three plain steps, next to real reviews from completed deals.
          Reviews come from order_reviews (double-blind rule); nothing invented. */}
      <section className="relative border-b border-rule bg-white py-14 sm:py-16">
        <Container>
          <div className={`grid items-start gap-10 ${homeReviews.length ? "lg:grid-cols-[1.35fr_1fr]" : ""}`}>
            <div data-reveal>
              <DashEyebrow>Buyer protection</DashEyebrow>
              <h2 className="max-w-[24ch] text-2xl sm:text-3xl">Your money is safe until the handover is done</h2>
              <p className="mt-3 max-w-[60ch] text-ink-soft">
                The seller is paid only after you confirm you have received everything you bought.
              </p>
              <ol className="mt-7 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: Wallet, title: "You pay", body: "By card, or bKash, Rocket, Nagad and bank in Bangladesh. Or through Escrow.com." },
                  { icon: Lock, title: "Durqo holds the payment", body: "The seller is not paid yet. You check every asset in the Transfer Room." },
                  { icon: BadgeCheck, title: "You approve, seller is paid", body: "Something wrong? Report an issue and the payment stays held." },
                ].map(({ icon: Icon, title, body }, i) => (
                  <li key={title} className="relative rounded-2xl border border-[#E4E7EC] bg-[#F7F8FA] p-5" data-reveal style={revealDelay(i * 90)}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-hover ring-1 ring-[#E4E7EC]">
                        <Icon size={19} />
                      </span>
                      <span className="mono text-xs font-semibold text-ink-faint">0{i + 1}</span>
                    </div>
                    <div className="mt-3 font-semibold text-ink">{title}</div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">{body}</p>
                  </li>
                ))}
              </ol>
              <Link href="/payments" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-hover hover:underline">
                How payments work <ArrowRight size={14} />
              </Link>
            </div>

            {homeReviews.length > 0 && (
              <div data-reveal style={revealDelay(150)}>
                <div className="mb-3 text-sm font-semibold text-ink">From completed deals on Durqo</div>
                <div className="space-y-3">
                  {homeReviews.map((r) => (
                    <figure key={r.id} className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                      <div className="flex gap-0.5 text-amber-400" aria-label={`${r.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }, (_, k) => (
                          <Star key={k} size={15} fill={k < r.rating ? "currentColor" : "none"} strokeWidth={1.6} />
                        ))}
                      </div>
                      <blockquote className="mt-2.5 text-[0.95rem] text-ink">&ldquo;{r.comment}&rdquo;</blockquote>
                      <figcaption className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-faint">
                        <span className="font-semibold text-ink-soft">{r.name}</span>
                        <span aria-hidden>·</span>
                        <span>{r.role === "seller" ? "Seller" : "Buyer"}</span>
                        {r.listingTitle && (
                          <>
                            <span aria-hidden>·</span>
                            <span className="truncate">{r.listingTitle.split(/\s+/).slice(0, 3).join(" ")}</span>
                          </>
                        )}
                        <span className="ml-auto inline-flex items-center gap-1 text-brand-hover">
                          <CheckCircle2 size={13} /> Completed deal
                        </span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Container>
      </section>

      {/* STATS BAR */}
      <section className="hbg-navy relative overflow-hidden py-7 sm:py-9">
        <Container>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4 sm:divide-x sm:divide-white/10">
            {statsBar.map(({ icon: Icon, value, label }, i) => (
              <div key={label} data-reveal style={revealDelay(i * 90)} className="flex items-center gap-3 sm:pl-6 sm:first:pl-0">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-brand ring-1 ring-white/10">
                  <Icon size={19} />
                </span>
                <div className="min-w-0">
                  <div className="mono truncate text-2xl font-semibold text-white sm:text-[1.7rem]">
                    <CountUp value={value} />
                  </div>
                  <div className="text-xs leading-snug text-white/60">{label}</div>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* CATEGORIES */}
      <section className="hbg-soft-a relative py-16 sm:py-20">
        <Container>
          <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <DashEyebrow>Explore</DashEyebrow>
              <h2 className="text-2xl sm:text-3xl">Find your kind of opportunity</h2>
            </div>
            <Link href="/buy" className="flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-hover">
              View all categories
              <ArrowRight size={14} />
            </Link>
          </div>
          {/* Dec 8, 2026: original tile design kept at the user's request. */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {topCategories.map((c, i) => {
              const Icon = CATEGORY_ICONS[c.id];
              const count = categoryCounts.get(c.id) ?? 0;
              // Every tile shares the same default appearance now — the
              // green border/background only ever appears on hover or
              // keyboard focus. The leading tile is real inventory's most
              // active category (topCategories is sorted by live listing
              // count), so it earns a "Popular" label instead of looking
              // pre-selected by default — and only when it genuinely has
              // listings, never on an empty catalog.
              const isPopular = i === 0 && count > 0;
              return (
                <Link
                  key={c.id}
                  href={`/buy/${c.id}`}
                  data-reveal
                  style={revealDelay(i * 70)}
                  className="group relative flex flex-col items-center gap-2.5 rounded-2xl border border-rule bg-paper p-5 text-center shadow-[0_1px_2px_rgba(11,19,36,0.04)] transition hover:-translate-y-0.5 hover:border-brand hover:bg-paper-raised hover:shadow-[0_16px_32px_-22px_rgba(15,23,41,0.25)] focus-visible:-translate-y-0.5 focus-visible:border-brand focus-visible:bg-paper-raised focus-visible:shadow-[0_16px_32px_-22px_rgba(15,23,41,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                >
                  {isPopular && (
                    <span className="absolute -top-2 right-3 rounded-full bg-brand px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-white">
                      Popular
                    </span>
                  )}
                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-paper-sunk text-brand-strong transition group-hover:bg-brand group-hover:text-white group-focus-visible:bg-brand group-focus-visible:text-white">
                    <Icon size={19} />
                  </span>
                  <span className="text-sm font-semibold text-ink">{c.name}</span>
                  <span className={`text-xs ${count > 0 ? "text-brand-hover" : "text-ink-faint"}`} style={{ fontFamily: "var(--font-mono)" }}>
                    {count > 0 ? `${count} listing${count === 1 ? "" : "s"}` : "Coming soon"}
                  </span>
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      {/* BUSINESSES GAINING ATTENTION */}
      <section className="hbg-soft-b relative py-16 sm:py-20">
        <Container>
          <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <DashEyebrow>Featured listings</DashEyebrow>
              <h2 className="text-2xl sm:text-3xl">Businesses gaining attention</h2>
              <p className="mt-2 max-w-[60ch] text-[0.95rem] leading-relaxed text-ink-soft">
                A selection of opportunities currently drawing buyer interest.
              </p>
            </div>
            <Button href="/buy" variant="secondary" className="min-h-11">
              View all listings
              <ArrowRight size={15} />
            </Button>
          </div>
          {featured.length > 0 ? (
            <div data-reveal>
              <FeaturedPager pageSize={FEATURED_PAGE_SIZE}>
                {featured.map((l) => (
                  <div key={l.id} data-tilt className="dq-tilt h-full">
                    <ListingCard listing={l} featured />
                  </div>
                ))}
              </FeaturedPager>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-rule-strong py-16 text-center text-sm text-ink-faint">
              No listings are published yet.
            </p>
          )}
        </Container>
      </section>

      {/* FOR BUYERS / FOR SELLERS — kept compact and balanced (Sep 6 2026
          refinement pass): both panels now carry the same content density
          (a headline, one line of copy, a CTA, and a 3-4 line checklist),
          rather than the buyer panel alone also carrying a decorative
          chart card. The seller panel's checklist states Durqo's real,
          published fee policy (see /sell and /terms — Success Fee section)
          rather than a generic reassurance line. */}
      <section className="hbg-soft-c relative py-16 sm:py-20">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <div data-reveal className="relative overflow-hidden rounded-2xl bg-brand-strong p-6 sm:p-8">
              <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-brand/10 blur-3xl" aria-hidden />
              <div className="relative">
                <DashEyebrow onDark>For buyers</DashEyebrow>
                <h3 className="text-3xl text-white">Acquire with a clearer picture.</h3>
                <p className="mt-3 max-w-[42ch] text-white/70">
                  Make smarter decisions with reviewed listings, transparent data and direct seller communication.
                </p>
                <Button href="/buy" size="lg" className="mt-6">
                  Browse opportunities
                  <ArrowRight size={16} />
                </Button>
                <div className="mt-6 flex flex-col gap-2.5">
                  {["Reviewed listings", "Performance data", "Direct seller communication"].map((t) => (
                    <span key={t} className="flex items-center gap-2 text-sm text-white/80">
                      <CheckCircle2 size={15} className="text-brand" />
                      {t}
                    </span>
                  ))}
                </div>

                <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[0.7rem] uppercase tracking-wide text-white/50">On Durqo right now</p>
                    <span className="flex items-center gap-1.5 text-[0.65rem] font-semibold text-brand">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-70" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
                      </span>
                      Live
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                    {[
                      { value: String(activeListings.length), label: "Listings" },
                      { value: fmtCompactUSD(totalListedValue), label: "Listed value" },
                      { value: String(activeCategoryCount), label: "Business types" },
                    ].map((st) => (
                      <div key={st.label} className="min-w-0">
                        <p className="mono truncate text-lg font-bold text-white sm:text-2xl">
                          <CountUp value={st.value} />
                        </p>
                        <p className="mt-0.5 text-[0.68rem] text-white/50">{st.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div data-reveal style={revealDelay(120)} className="relative overflow-hidden rounded-2xl bg-brand-soft p-6 sm:p-8">
              <div className="pointer-events-none absolute -bottom-16 -right-16 h-64 w-64 rounded-full bg-brand/15 blur-3xl" aria-hidden />
              <div className="pointer-events-none absolute -left-8 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full bg-brand/10 blur-2xl" aria-hidden />
              <div className="relative">
                <DashEyebrow>For sellers</DashEyebrow>
                <h3 className="text-3xl text-ink">Turn your business into an opportunity.</h3>
                <p className="mt-3 max-w-[42ch] text-ink-soft">
                  Reach qualified buyers and get a fair valuation for your digital business.
                </p>
                <Button href="/valuation" size="lg" className="mt-6">
                  Get a free valuation
                  <ArrowRight size={16} />
                </Button>
                <div className="mt-6 flex flex-col gap-2.5">
                  {[
                    "Free valuation",
                    "No upfront listing fee",
                    // Sourced from src/lib/fees.ts (the top tier is always
                    // the highest Success Fee rate) rather than a hardcoded
                    // "10%" literal, so this line can't drift from /sell,
                    // /terms, and /contact if the schedule ever changes.
                    `Success fee starting at ${fmtRate(SUCCESS_FEE_TIERS[0].rate)}, only when sold`,
                    "Professional support from listing to close",
                  ].map((t) => (
                    <span key={t} className="flex items-center gap-2 text-sm text-ink-soft">
                      <CheckCircle2 size={15} className="shrink-0 text-brand" />
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* HOW IT WORKS — Oct 19, 2026: the static 3-step row became an
          animated product tour (DealTour) that plays one deal from browsing
          to payout. Same #how-it-works anchor the header nav links to. */}
      <section id="how-it-works" className="hbg-mint relative scroll-mt-20 overflow-hidden py-16 sm:py-24">
        <Container>
          <div data-reveal className="mb-10 text-center sm:mb-12">
            <DashEyebrow center>How it works</DashEyebrow>
            <h2 className="text-2xl sm:text-3xl">One deal, from discovery to payout</h2>
            <p className="mx-auto mt-3 max-w-[56ch] text-[0.95rem] leading-relaxed text-ink-soft">
              See how buying and selling a digital business works on Durqo, step by step.
            </p>
          </div>
          <div data-reveal>
            <DealTour />
          </div>
        </Container>
      </section>

      {/* CONFIDENCE / TRUST — Oct 5, 2026 rebuild to match an exact
          user-supplied mockup: a dotted grid + arc decoration on the dark
          navy background, a document-stack illustration (replacing the
          prior concentric-ring shield badge) in "The Durqo Review
          Standard" panel, and the four right-column items as a 2x2 card
          grid (replacing the previous single-column stacked rows) with
          bordered/outlined icon badges (replacing the solid-fill badges
          from the two prior passes, both rejected on feedback). Desktop
          keeps the established 42/58 split (fr units, not percent, so the
          column gap doesn't push past 100% width); mobile stacks to one
          column, with the card grid dropping to a single column below the
          `sm` breakpoint so nothing feels cramped. */}
      <section className="hbg-navy-deep relative overflow-hidden py-16 sm:py-20 lg:py-24">
        <MouseGlow />
        {/* Decorative background — purely cosmetic, kept at very low
            opacity so it never competes with the real content above it. */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <svg className="absolute left-0 top-0 h-40 w-40 text-white/10" aria-hidden>
            <pattern id="confidence-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1.5" fill="currentColor" />
            </pattern>
            <rect width="100%" height="100%" fill="url(#confidence-dots)" />
          </svg>
          <svg
            className="absolute -right-10 -top-10 h-56 w-56 text-white/10 sm:h-64 sm:w-64"
            viewBox="0 0 200 200"
            fill="none"
          >
            <path d="M200 100A100 100 0 0 1 100 0" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="absolute right-16 top-6 h-1.5 w-1.5 rounded-full bg-brand sm:right-20 sm:top-8" />
          <span className="absolute bottom-10 left-6 h-1 w-1 rounded-full bg-white/20" />
          <span className="absolute bottom-24 left-16 h-1 w-1 rounded-full bg-white/15" />
        </div>

        <Container className="relative">
          <div className="mx-auto max-w-[1240px]">
            <div className="grid items-start gap-10 md:grid-cols-2 md:gap-x-10 lg:grid-cols-[0.42fr_0.58fr] lg:gap-x-16">
              <div>
                <DashEyebrow onDark>Our commitment</DashEyebrow>
                <h2 className="text-4xl font-extrabold leading-[1.1] text-white sm:text-[2.75rem]">
                  Confidence at every step.
                </h2>
                <p className="mt-4 max-w-[46ch] text-[0.95rem] leading-relaxed text-white/65">
                  Clear review steps, verified signals and a tracked deal process help buyers and sellers make
                  informed decisions.
                </p>

                {/* Assurance panel — describes Durqo's real, available review
                    process (see CONFIDENCE below for the fuller writeups),
                    never a guarantee that every listing/seller has already
                    completed every check. */}
                <div className="relative mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                  <p className="text-sm font-semibold text-white/60">
                    The Durqo review standard
                  </p>

                  <div className="mt-6 flex items-center gap-6">
                    {/* Document-stack illustration — two offset "listing"
                        cards with a checkmark badge overlapping the front
                        one, standing in for a reviewed/approved document. */}
                    <div className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24">
                      <div
                        className="absolute left-0 top-3 h-16 w-14 -rotate-6 rounded-lg border border-white/15 bg-white/[0.04] sm:h-20 sm:w-16"
                        aria-hidden
                      />
                      <div className="absolute left-3 top-0 h-16 w-14 rounded-lg border border-white/15 bg-white/[0.07] p-2.5 sm:h-20 sm:w-16">
                        <span className="block h-1 w-7 rounded-full bg-white/25 sm:w-8" />
                        <span className="mt-1.5 block h-1 w-9 rounded-full bg-white/25 sm:w-10" />
                        <span className="mt-1.5 block h-1 w-5 rounded-full bg-white/25 sm:w-6" />
                      </div>
                      <span className="absolute left-2 top-1 h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />
                      <span className="absolute -bottom-1 right-0 grid h-8 w-8 place-items-center rounded-full bg-brand text-white shadow-[0_8px_16px_-6px_rgba(16,185,129,0.65)] sm:h-9 sm:w-9">
                        <Check size={16} strokeWidth={2.5} />
                      </span>
                    </div>

                    <div className="h-16 w-px shrink-0 bg-white/10 sm:h-20" aria-hidden />

                    <div className="min-w-0 flex-1">
                      {REVIEW_STANDARD_ITEMS.map((t, i) => (
                        <div
                          key={t}
                          className={`flex items-center gap-2.5 py-2 ${
                            i < REVIEW_STANDARD_ITEMS.length - 1 ? "border-b border-white/10" : ""
                          }`}
                        >
                          <CheckCircle2 size={16} className="shrink-0 text-brand" />
                          <span className="text-sm font-medium text-white/80">{t}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {CONFIDENCE.map(({ icon: Icon, title, body }, i) => (
                  <div
                    key={title}
                    data-reveal
                    style={revealDelay((i % 2) * 90)}
                    className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 transition-colors duration-200 hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <span className="dq-icon-pop grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/5 text-brand">
                      <Icon size={20} strokeWidth={1.75} />
                    </span>
                    <h4 className="mt-4 text-base font-bold text-white">{title}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-white/60">{body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* PAY YOUR WAY — Oct 19, 2026 premium pass. Payment and payout
          methods the marketplace actually supports today (see /payments and
          /seller-payouts), shown as brand-colored wordmarks in text, not
          third-party logo files. */}
      <section className="hbg-soft-a relative py-12 sm:py-14">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            {PAY_ROWS.map((row, r) => (
              <div
                key={row.label}
                data-reveal
                style={revealDelay(r * 120)}
                className="rounded-2xl border border-rule bg-paper-sunk/50 p-6 sm:p-7"
              >
                <DashEyebrow>{row.label}</DashEyebrow>
                <h3 className="text-xl font-semibold text-ink sm:text-2xl">{row.title}</h3>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {row.items.map((m, i) => (
                    <span
                      key={m.name}
                      data-reveal
                      style={{ ...revealDelay(r * 120 + i * 60), color: m.color }}
                      className="rounded-lg border border-rule bg-paper-raised px-3 py-1.5 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-current"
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

      {/* FINAL CTA — trimmed to a compact ~280-320px band on desktop
          (Sep 6 2026 refinement pass); content and both buttons unchanged. */}
      <section className="hbg-soft-a pb-14 pt-2 sm:pb-20">
        <Container>
          <div data-reveal className="relative rounded-[28px] bg-gradient-to-br from-brand/50 via-white/10 to-[#3B82F6]/40 p-px">
            <div className="relative overflow-hidden rounded-[27px] bg-[radial-gradient(70%_90%_at_50%_0%,rgba(16,185,129,0.22),transparent_60%),linear-gradient(180deg,#0B1324,#0E1A30)] px-6 py-14 text-center sm:px-10 sm:py-20">
              <MouseGlow />
              {/* Nov 15, 2026: faint grid removed ("square square dorra kata valo lagsena"). */}
              <div className="dq-glow pointer-events-none absolute -bottom-32 left-1/2 h-72 w-[38rem] -translate-x-1/2 rounded-full bg-brand/15 blur-3xl" aria-hidden />

              {/* Decorative category tiles floating at the sides (desktop
                  only), in the same accent colors as the listing cards. */}
              {[
                { id: "websites", pos: "left-[7%] top-[18%]", cls: "dq-float" },
                { id: "saas", pos: "left-[13%] bottom-[16%]", cls: "dq-float-alt" },
                { id: "youtube-channels", pos: "left-[3%] top-[52%]", cls: "dq-float-alt" },
                { id: "e-commerce", pos: "right-[7%] top-[16%]", cls: "dq-float-alt" },
                { id: "ai-apps-tools", pos: "right-[13%] bottom-[18%]", cls: "dq-float" },
                { id: "apps-tools", pos: "right-[3%] top-[50%]", cls: "dq-float" },
              ].map(({ id, pos, cls }) => {
                const Icon = CATEGORY_ICONS[id];
                const color = CATEGORY_ACCENTS[id] ?? "#10B981";
                return Icon ? (
                  <span
                    key={id}
                    className={`${cls} pointer-events-none absolute ${pos} hidden h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.06] backdrop-blur-sm lg:grid`}
                    style={{ color, boxShadow: `0 10px 30px -12px ${color}` }}
                    aria-hidden
                  >
                    <Icon size={20} />
                  </span>
                ) : null;
              })}

              <div className="relative mx-auto max-w-[640px]">
                <h2 className="text-3xl leading-tight text-white sm:text-[2.75rem]">
                  Ready to find your{" "}
                  <span className="bg-gradient-to-r from-[#34D399] via-brand to-[#2DD4BF] bg-clip-text text-transparent">
                    next opportunity?
                  </span>
                </h2>
                <p className="mx-auto mt-4 max-w-[52ch] text-center text-white/65">
                  Browse reviewed listings, or get a free valuation on the business you&rsquo;re ready to sell.
                </p>
                <div className="mt-9 flex flex-wrap justify-center gap-3">
                  <Button href="/buy" size="lg" className="dq-shine w-full shadow-[0_12px_28px_-12px_rgba(16,185,129,0.9)] sm:w-auto">
                    Explore businesses
                    <ArrowRight size={16} />
                  </Button>
                  <Button href="/valuation" variant="on-dark" size="lg" className="w-full sm:w-auto">
                    Get a free valuation
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
