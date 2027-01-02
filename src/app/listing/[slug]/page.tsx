import { EARNING_LABEL } from "@/lib/earning-status";
import MemberPriceHistory from "@/components/membership/MemberPriceHistory";
import { signProofUrls } from "@/lib/storage/proof-urls";
import { createAdminClient } from "@/lib/supabase/admin";
import { escrowConfirmed } from "@/lib/payment-providers";
import { SALE_OUTCOME_LABEL, showsSoldSeal } from "@/lib/sale-outcome";
import { createElement } from "react";
import type { Metadata } from "next";
import ListingViewTracker from "@/components/listings/ListingViewTracker";
import { notFound } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import clsx from "clsx";
import {
  ShieldCheck,
  ChevronRight,
  CheckCircle2,
  UserRound,
  ExternalLink,
  Eye,
  ThumbsUp,
  Clock,
  Calendar,
  MailCheck,
  Star,
  BarChart3,
  Info,
  LineChart,
  TrendingUp,
  Coins,
  Layers,
  Copyright as CopyrightIcon,
  PlayCircle,
  Search,
  Radar,
  Link2,
  Users,
  Package,
  Blocks,
  CreditCard,
  HelpCircle,
  MessageCircle,
  BadgeCheck,
  type LucideIcon,
} from "lucide-react";
import { permanentRedirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getListingById, getListingBySlug } from "@/lib/data/listings.server";
import { loadListingVerification } from "@/lib/data/verification.server";
import VerificationPanel from "@/components/listings/VerificationPanel";
import { isUuid } from "@/lib/slug";
import { CATEGORY_MAP, QUICK_STAT_LABELS, QuickStatKey } from "@/lib/categories";
import { categoryIcon } from "@/lib/category-icons";
import { NICHE_MAP } from "@/lib/niches";
import { INDUSTRY_MAP } from "@/lib/industries";
import { INDUSTRY_ID_SPACE_CATEGORIES } from "@/lib/categories";
import { APP_NICHE_MAP } from "@/lib/app-niches";
import { MONETIZATION_MAP } from "@/lib/monetization-types";
import { fmtUSD, fmtNumber, fmtDisplayUrl, toHref, youtubeThumbnailUrl } from "@/lib/format";
import { ONLINE_DEPOSIT_CAP } from "@/lib/payment-terms";
import { BUSINESS_PLATFORM_MAP } from "@/lib/business-platforms";
import { countryFlagEmoji, countryName } from "@/lib/countries";
import IncomeHistoryPanel from "@/components/IncomeHistoryPanel";
import { last12MonthSeries } from "@/lib/income-averages";
import GoogleAnalyticsLivePanel from "@/components/GoogleAnalyticsLivePanel";
import FaqAccordion from "@/components/FaqAccordion";
import CommentsPanel from "@/components/CommentsPanel";
import ProofGalleryButton from "@/components/ProofGalleryButton";
import BuyNowButton from "@/components/BuyNowButton";
import MakeOfferButton from "@/components/MakeOfferButton";
import { effectiveStatus } from "@/lib/offers";
import { canViewPassport, type PassportVisibility } from "@/lib/passport";
import { FileCheck2 } from "lucide-react";
import SoldSeal from "@/components/listings/SoldSeal";
import WishlistButton from "@/components/WishlistButton";
import ChatWithSellerButton from "@/components/ChatWithSellerButton";
import { sellerProfilePath } from "@/lib/seller-url";
import GatedContent from "@/components/GatedContent";
import ConnectedBadge from "@/components/ConnectedBadge";
import { gscSiteMatches } from "@/lib/google-extra-connect";
import GscLivePanel, { type GscPanelReport } from "@/components/listings/GscLivePanel";
import Container from "@/components/ui/Container";
import { Badge, statusLabel } from "@/components/ui/Badge";
import { OverviewText } from "@/components/listings/OverviewText";
import { stripOverviewMarkup } from "@/lib/overview-format";
import { INCOME_PROVIDER_NAME } from "@/lib/income-sources";

// Listings are now real, changing data from Supabase (with a mock-data
// fallback baked into getListingById) rather than a fixed set known at
// build time, so this page renders per-request instead of being statically
// generated for a hardcoded list of mock IDs.
export const dynamic = "force-dynamic";

// Sep 8, 2026 technical-SEO pass (Section 8/9/12): dynamic per-listing
// metadata built only from real, already-public Supabase fields — no
// hardcoded copy, no invented data. `getListingById` returns a row
// regardless of status (drafts/pending/archived included — that's existing,
// pre-SEO-pass behavior this task doesn't change), so `robots` is forced to
// noindex,nofollow for anything that isn't actually public yet (Section 10).
// The OG image is always the site default: this data model has no
// public-facing marketing photo (the only per-listing images are proof-of-
// income/GA/GSC/SEMrush/Ahrefs verification screenshots — evidence, not
// something to publish via a social-share preview, per Section 25).
// Sep 16, 2026 ("listing er url business name e hobe"): the route segment
// is now the listing's slug, not its raw id. A param is resolved as a slug
// first; if that misses and the param happens to be a bare UUID, it's
// almost certainly an old pre-slug link (shared or already indexed) —
// resolve it by id too, so generateMetadata can still build a canonical
// URL for it, and the page component below 301s it to that canonical slug
// URL instead of 404ing. See src/lib/slug.ts.
async function resolveListingByParam(param: string) {
  const bySlug = await getListingBySlug(param);
  if (bySlug) return bySlug;
  if (isUuid(param)) return getListingById(param);
  return undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const listing = await resolveListingByParam(slug);
  if (!listing) return {};

  const category = CATEGORY_MAP[listing.categoryId];
  const categoryName = category?.name ?? listing.categoryId;
  const canonical = `https://www.durqo.com/listing/${listing.slug}`;
  // Sep 21, 2026 fix (found while building the preview system below):
  // `listing.status` is deliberately narrowed to "published" | "sold" only
  // (mapListing.ts) — reading it here meant `isPublic` was silently always
  // true, so a draft/pending/archived listing's page never actually got
  // marked noindex,nofollow as this comment always intended. `rawStatus`
  // carries the real, unfiltered status for exactly this kind of check.
  const isPublic = listing.rawStatus === "published" || listing.rawStatus === "sold";

  const longTitle = `${listing.title} - ${categoryName} for Sale | Durqo`;
  const title = longTitle.length > 65 ? `${listing.title} for Sale | Durqo` : longTitle;

  const askingPrice = listing.discountedPrice ?? listing.price;
  const description =
    askingPrice != null
      ? `${listing.title} is for sale on Durqo for ${fmtUSD(askingPrice)}. See its numbers, proof and what is included, then buy safely by ${escrowConfirmed() ? "card, bKash or Escrow.com" : "card or bKash"}.`
      : `${listing.title} is for sale on Durqo. See its numbers, proof and what is included, then buy safely by ${escrowConfirmed() ? "card, bKash or Escrow.com" : "card or bKash"}.`;

  return {
    title,
    description,
    robots: isPublic ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical },
    openGraph: {
      type: "website",
      siteName: "Durqo",
      title,
      description,
      url: canonical,
      // Image comes from ./opengraph-image.tsx (one per listing, Dec 23, 2026).
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      // Image comes from ./twitter-image.tsx (same per-listing picture).
    },
  };
}

// ---------------------------------------------------------------------------
// Premium card design system (Sep 2026 redesign, v2) — every section on this
// page is exactly one card: an icon + heading (+ optional subtitle/action)
// header, then all of that section's data inside the same card body. This
// is deliberately more restrained than the first attempt at this redesign
// (reverted): no borrowed reference-mockup colors, just Durqo's own
// paper/ink/brand tokens (globals.css) pushed further with soft elevation,
// generous spacing and a divided-grid pattern for stats so numbers read like
// one cohesive data table rather than a scatter of floating boxes. Scoped
// entirely to this page and the handful of components exclusive to it, so
// nothing here touches the shared design tokens or any other route.
// ---------------------------------------------------------------------------

/** Section-card chrome: icon badge + title (+ subtitle/action) header, one
 *  bordered/elevated container per section. `bodyClassName` lets a section
 *  opt out of the default padding when its content (a StatGrid) wants to
 *  bleed edge-to-edge with its own internal divider lines. */
function SectionCard({
  title,
  icon: Icon,
  subtitle,
  action,
  actionInline = false,
  bodyClassName,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  subtitle?: string;
  action?: React.ReactNode;
  /** Keep `action` on the right of the title even on phones (Dec 22, 2026). */
  actionInline?: boolean;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className={`flex items-center justify-between border-b border-rule px-5 py-4 sm:gap-3 sm:px-6 ${actionInline ? "gap-2" : "flex-wrap gap-3"}`}>
        <div className={`flex min-w-0 items-center ${actionInline ? "gap-2 sm:gap-3" : "gap-3"}`}>
          {Icon && (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F3F5F7] text-brand-hover ring-1 ring-[#E8EBEF]">
              <Icon size={17} />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink sm:text-lg">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className={bodyClassName ?? "p-5 sm:p-6"}>{children}</div>
    </section>
  );
}

/** A plain green-dot + text "Connected" indicator — lighter-weight than a
 *  solid pill badge, used consistently for every live-data connection
 *  (Google Analytics, Channel Analytics) per earlier design feedback. */
function ConnectedIndicator() {
  // Dec 22, 2026: shared badge (src/components/ConnectedBadge.tsx).
  return <ConnectedBadge />;
}

// `href` is optional (Sep 19, 2026: Social Media Accounts tiles can link out
// to the platform page itself) — every other StatGrid caller simply omits
// it and gets the original plain, non-clickable tile.
type StatItem = { label: string; value: string | number | undefined; href?: string };

/** The core "all this section's data in one place" primitive: a gapped grid
 *  of individually-boxed stat tiles (value on top, label below) — per user
 *  feedback (Sep 8 2026) on the divided-line grid this replaced, each stat
 *  reads better sitting in its own bordered rectangle than as a cell in one
 *  continuous ruled table. Cells with an undefined/empty value are dropped. */
function StatGrid({ items, colsDesktop = 4 }: { items: StatItem[]; colsDesktop?: 3 | 4 | 5 }) {
  const visible = items.filter((i) => i.value !== undefined && i.value !== "");
  if (!visible.length) return null;
  const desktopColsClass = colsDesktop === 3 ? "sm:grid-cols-3" : colsDesktop === 5 ? "sm:grid-cols-5" : "sm:grid-cols-4";
  return (
    <div className={`grid grid-cols-2 gap-3 ${desktopColsClass}`}>
      {visible.map((item) => {
        const Tile = item.href ? "a" : "div";
        return (
          <Tile
            key={item.label}
            {...(item.href ? { href: item.href, target: "_blank", rel: "noreferrer" } : {})}
            className={`rounded-xl border border-[#EBEEF2] bg-[#F7F8FA] p-4 ${item.href ? "transition-colors hover:border-[#CBD2DC] hover:bg-white" : ""}`}
          >
            {/* Sep 16 2026 (site owner request): was text-lg/sm:text-xl font-bold —
                read as oversized once a tile's value is a wrapped two-line phrase
                ("Austin, USA (Remote team)", "AI & Automation, Business") rather
                than a short number. Sized down and dropped to font-semibold so
                long values sit comfortably at two lines without dominating the
                tile; short numeric values (450K, 6, $180,000) still read fine
                at this size. */}
            <div className="mono text-sm font-semibold leading-snug tracking-tight text-ink sm:text-base">{typeof item.value === "number" ? fmtNumber(item.value) : item.value}</div>
            <div className="mono mt-1.5 flex items-center gap-1 text-[0.68rem] font-medium uppercase tracking-wider text-ink-faint">
              {item.label}
              {item.href && <ExternalLink size={10} className="shrink-0" />}
            </div>
          </Tile>
        );
      })}
    </div>
  );
}

/** Label-only sibling of StatGrid, for a section whose "data" is a set of
 *  short tags (e.g. Monetization Methods) rather than value/label pairs —
 *  same individually-boxed-tile treatment as StatGrid. */
function LabelGrid({ labels, colsDesktop = 3 }: { labels: string[]; colsDesktop?: 3 | 4 }) {
  if (!labels.length) return null;
  const desktopColsClass = colsDesktop === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3";
  return (
    <div className={`grid grid-cols-2 gap-3 ${desktopColsClass}`}>
      {labels.map((label) => (
        <div key={label} className="rounded-xl border border-[#EBEEF2] bg-[#F7F8FA] px-4 py-3.5 text-sm font-medium text-ink">
          {label}
        </div>
      ))}
    </div>
  );
}

// Request time for this server render (offer expiry check).
function requestNow() {
  return Date.now();
}

export default async function ListingDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const listing = await resolveListingByParam(slug);
  if (!listing) notFound();
  // Old bare-UUID link (or any URL that doesn't match this listing's
  // current slug) — send it to the canonical slug URL rather than serving
  // the page at a non-canonical address.
  if (slug !== listing.slug) permanentRedirect(`/listing/${listing.slug}`);
  const verification = await loadListingVerification(listing.id);

  // Sep 9, 2026: who's viewing decides what the merged FAQ/comments section
  // below can do — a logged-in visitor can post a new question, and only
  // the listing's own seller sees the "Reply as seller" control on an
  // unanswered one. See src/components/CommentsPanel.tsx and
  // src/lib/actions/comments.ts for the rest of this feature.
  const supabase = await createClient();
  const {
    data: { user: viewer },
  } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const isListingSeller = !!viewer && viewer.id === listing.seller.id;
  // Step 8 (Dec 26, 2026): show the Business Passport link only to people
  // Durqo allows (28 Dec 2026: public unless an admin hid it).
  let showPassport = false;
  {
    const pa = createAdminClient();
    if (pa && listing.slug) {
      const [{ data: pp }, { data: vp }] = await Promise.all([
        pa.from("listing_passports").select("visibility").eq("listing_id", listing.id).maybeSingle(),
        viewer ? pa.from("profiles").select("role").eq("id", viewer.id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      showPassport = canViewPassport((pp?.visibility as PassportVisibility) ?? "public", { id: viewer?.id ?? null, isAdmin: vp?.role === "admin" }, listing.seller.id);
    }
  }

  // Step 12 (Dec 26, 2026): the viewer's own open or accepted offer, if any.
  let viewerOffer: { amount: number; status: string } | null = null;
  if (viewer && supabase && !isListingSeller) {
    const { data: off } = await supabase
      .from("listing_offers")
      .select("amount, status, expires_at, pay_by")
      .eq("listing_id", listing.id)
      .eq("buyer_id", viewer.id)
      .in("status", ["open", "accepted"])
      .maybeSingle();
    if (off && effectiveStatus(off as { status: "open" | "accepted"; expires_at: string; pay_by: string | null }, requestNow()) !== "expired") {
      viewerOffer = { amount: Number(off.amount), status: off.status as string };
    }
  }
  // Dec 21, 2026: every buyer in Bangladesh who chose "Pay by Card" since
  // Nov 5 ended up with an expired, unpaid Stripe checkout (10 of 10).
  // Buyers whose profile country is Bangladesh now see "Pay in BDT" first,
  // marked as recommended (see BuyNowButton's `preferBdt`). Signed-out
  // visitors, or a profile with no country, fall back to Vercel's
  // IP-country header.
  let viewerCountry: string | null = null;
  if (supabase && viewer) {
    const { data: viewerProfile } = await supabase.from("profiles").select("country").eq("id", viewer.id).maybeSingle();
    viewerCountry = (viewerProfile?.country as string | null) ?? null;
  }
  if (!viewerCountry) viewerCountry = (await headers()).get("x-vercel-ip-country");

  // 2026-09-19 request ("Business Overview porjonto login chara dekha
  // jabe... Full listing dekhte hole log in korte hobe"): a signed-out
  // visitor sees the header/Quick Statistics/Overview and nothing past
  // that — every remaining section is blurred behind a "sign up to see
  // this" card (GatedContent) to drive marketplace registrations. `locked`
  // is computed once here since it's the same condition (no `viewer`) for
  // every gated block below; `next` is where the visitor lands right back
  // on this same listing, fully unlocked, once they've logged in or
  // registered (see /auth/callback, LoginForm.tsx, RegisterForm.tsx).
  const locked = !viewer;
  const nextPath = `/listing/${listing.slug}`;

  // Sep 21, 2026 ("listing publish korar age, pore, admin theke and seller
  // theke o [preview]" — an all-status preview system): getListingBySlug/
  // getListingById (listings.server.ts) only ever resolve a draft/pending/
  // archived listing's row for its own seller or for a confirmed admin
  // (everyone else's request 404s, same as before this feature existed) —
  // so simply being on this page with a non-public status already proves
  // the viewer is one of those two. No extra role check needed here; this
  // banner just makes it visually obvious that what they're looking at
  // isn't live on the marketplace yet.
  //
  // Deliberately reads `listing.rawStatus`, not `listing.status` — the
  // latter is narrowed to just "published" | "sold" everywhere on purpose
  // (see mapListing's comment on it), so it would never show "draft" here
  // even though this page is exactly the one place that distinction matters.
  const isPreview = listing.rawStatus !== "published" && listing.rawStatus !== "sold";
  const previewStatusPhrase: Record<string, string> = {
    draft: "in Draft",
    pending_review: "In Review",
    archived: "Archived",
  };

  const category = CATEGORY_MAP[listing.categoryId];
  const price = listing.discountedPrice ?? listing.price;
  // Seller card country + flag (Sep 30, 2026) — from the structured
  // profiles.country ISO code (see src/lib/countries.ts), separate from the
  // free-text `location` line already shown above it.
  const sellerCountryName = countryName(listing.seller.country);
  const sellerFlag = countryFlagEmoji(listing.seller.country);
  // Most recent 12 months only; older months can remain stored after an
  // edit (Oct 8, 2026), and the panel is labelled "last 12 months".
  // Nov 4, 2026 ("onek business er income thakena... sob month er income 0
  // and graph e o sob month er income 0 dekhabe"): a listing with no income
  // data still shows Proof of Income, as the last 12 completed months at $0.
  // Dec 15, 2026: always the last 12 completed months, $0 where the seller
  // reported nothing, matching the 3/6/12-month averages below the chart.
  // 28 Dec 2026 (owner: "Connected hole proof of revenue data o auto fill"):
  // when income is read from a connected source (YouTube with revenue access,
  // Stripe, WooCommerce, Google AdSense, AdMob), Proof of Revenue shows those
  // numbers, updated daily, with a Connected badge, instead of typed numbers.
  // Amounts in US dollars only; nothing is converted.
  const incAdmin = createAdminClient();
  const [{ data: ytConn }, { data: incConns }, { data: incRows }] = incAdmin
    ? await Promise.all([
        listing.categoryId === "youtube-channels"
          ? incAdmin.from("listing_youtube_connections").select("status, monetary_access, last_synced_at, totals").eq("listing_id", listing.id).maybeSingle()
          : Promise.resolve({ data: null }),
        incAdmin.from("listing_income_connections").select("provider, status, last_synced_at, currency").eq("listing_id", listing.id).eq("status", "active"),
        incAdmin.from("listing_connected_income").select("provider, month, amount, currency").eq("listing_id", listing.id),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const PROVIDER_NAME: Record<string, string> = (INCOME_PROVIDER_NAME as Record<string, string>);
  const connectedByMonth = new Map<string, number>();
  const connectedSources: string[] = [];
  let connectedSyncedAt: string | null = null;
  const ytRev =
    ytConn?.status === "active" && ytConn.monetary_access
      ? ((ytConn.totals as { revenueByMonth?: Record<string, number> | null } | null)?.revenueByMonth ?? null)
      : null;
  if (ytRev) {
    connectedSources.push("YouTube Analytics");
    connectedSyncedAt = (ytConn?.last_synced_at as string | null) ?? null;
    for (const [m, v] of Object.entries(ytRev)) connectedByMonth.set(m, (connectedByMonth.get(m) ?? 0) + Number(v));
  }
  for (const c of (incConns ?? []) as { provider: string; last_synced_at: string | null; currency: string | null }[]) {
    const rows = ((incRows ?? []) as { provider: string; month: string; amount: number; currency: string }[]).filter(
      (r) => r.provider === c.provider && String(r.currency).toUpperCase() === "USD"
    );
    if (!rows.length) continue;
    connectedSources.push(PROVIDER_NAME[c.provider] ?? c.provider);
    if (c.last_synced_at && (!connectedSyncedAt || c.last_synced_at > connectedSyncedAt)) connectedSyncedAt = c.last_synced_at;
    for (const r of rows) {
      const m = String(r.month).slice(0, 7);
      connectedByMonth.set(m, (connectedByMonth.get(m) ?? 0) + Number(r.amount));
    }
  }
  const incomeSeries = connectedSources.length
    ? last12MonthSeries([...connectedByMonth.entries()].map(([m, v]) => ({ month: `${m}-01`, income: Math.round(v * 100) / 100 })))
    : last12MonthSeries(listing.monthlyStats);
  const incomeConnected = connectedSources.length
    ? {
        source: connectedSources.join(" + "),
        syncedAt: connectedSyncedAt,
        note: ytRev
          ? "Includes YouTube's estimated revenue (ads and other YouTube earnings). Income earned outside the connected accounts, such as sponsorships, isn't included."
          : "Read directly from the connected accounts. Income earned elsewhere isn't included.",
      }
    : null;

  // Websites/E-commerce Quick Stat label overrides (Business Page Layout
  // .docx, Sep 1, 2026 revision): "Monthly Income"/"Monthly Views" are
  // computed averages for these two categories (see mapListing), so the
  // label clarifies that — scoped here rather than in the shared
  // QUICK_STAT_LABELS map since every other category still shows a
  // manually-entered value under the plain "Monthly Income"/"Monthly Views"
  // label.
  // YouTube Channels label overrides (Design & Development New.pdf, Sep 4
  // 2026): "Business Location" -> "Channel Location", "Monthly Income" ->
  // "Avg. Monthly Revenue" (same averaging as Websites/E-commerce, just
  // sourced from this category's own Proof of Income entries), and
  // "Subscribers" -> "Total Subscribers" — scoped to this category only so
  // Newsletters' plain "Subscribers" label is untouched.
  // Social Media Accounts label overrides (Design & Development New.pdf,
  // Sep 5, 2026): this category's whole Quick Statistics vocabulary talks
  // about "the account" rather than "the business" — "Business Location" ->
  // "Account Location", "Monthly Income" -> "Avg. Monthly Revenue" (same
  // averaging as every other category), "Followers" -> "Total Followers",
  // "Business Age" -> "Account Age". "Account Type" already reads correctly
  // from the shared QUICK_STAT_LABELS map, no override needed.
  // AI Apps & Tools (Design & Development New.pdf, Sep 5, 2026 — a brand
  // new category) gets the same "Avg. Monthly Revenue" treatment as SaaS;
  // "Business Type" already reads correctly from the shared
  // QUICK_STAT_LABELS map, no override needed.
  // Startup Business (user request, Sep 5, 2026 — a brand new category):
  // "Business Location" -> "Company Location", "Monthly Income" -> "Avg.
  // Monthly Income" (same averaging as every other category), "Business
  // Type" -> "Business Model" (this category's own curated list of
  // business models, src/lib/startup-business-models.ts, reusing the
  // shared business_type column). "Funding Stage"/"Funding Raised"/"Team
  // Size"/"Business Age" all already read correctly from the shared
  // QUICK_STAT_LABELS map, no override needed. Niche/Industry labeling is
  // handled generically via INDUSTRY_ID_SPACE_CATEGORIES below (categories.ts) —
  // this category shares SaaS's "Industry" option list/label.
  const quickStatLabelOverrides: Partial<Record<QuickStatKey, string>> =
    listing.categoryId === "websites"
      ? { monthly_income: "Avg. Monthly Revenue", monthly_views: "Avg. Monthly Views", age: "Website Age" }
      : listing.categoryId === "e-commerce"
      ? { monthly_income: "Avg. Monthly Revenue", monthly_views: "Avg. Monthly Views" }
      : listing.categoryId === "youtube-channels"
        ? { location: "Channel Location", monthly_income: "Avg. Monthly Revenue", subscribers: "Total Subscribers" }
        : listing.categoryId === "social-media-accounts"
          ? { location: "Account Location", monthly_income: "Avg. Monthly Revenue", followers: "Total Followers", age: "Account Age" }
          : listing.categoryId === "saas" || listing.categoryId === "ai-apps-tools"
            ? { monthly_income: "Avg. Monthly Revenue" }
            : listing.categoryId === "apps-tools"
              ? { location: "App Location", monthly_income: "Avg. Monthly Revenue", age: "App Age", total_reviews: "Reviews", total_downloads: "Downloads/Installs" }
              : listing.categoryId === "startup-business"
                ? { location: "Company Location", monthly_income: "Avg. Monthly Revenue", business_type: "Business Model" }
                : {};

  // YouTube Channels Quick Statistics — trimmed to just Channel Location,
  // Avg. Monthly Revenue, and Channel Age (Sep 2026 request: only these plus
  // the always-shown Niche/Asking Price belong in Quick Statistics for this
  // category). Subscribers/Total Views/Total Videos stay in
  // category.quickStats (categories.ts) so buildQuickStats() still computes
  // them into listing.quickStats — the "Channel Analytics" panel further
  // down the page (renamed/moved from "YouTube Channel Overview", see
  // below) reads those same values directly, so they aren't lost, just no
  // longer duplicated in the Quick Statistics grid below.
  const quickStatDisplayKeys: QuickStatKey[] =
    listing.categoryId === "youtube-channels"
      ? (category?.quickStats.filter((k) => k === "location" || k === "monthly_income" || k === "channel_age") ?? [])
      : (category?.quickStats ?? []);

  // Real uploaded verification screenshots, grouped by which data section
  // they belong to — empty when this listing predates real Storage uploads
  // (ProofGalleryButton falls back to a placeholder in that case).
  // 26 Dec 2026 (Step 1, P0-1): proof screenshots are served through
  // short-lived signed links, and only to signed-in visitors (the same people
  // who can already open the gated proof sections). Signed-out visitors get
  // no links at all.
  const proofAdmin = viewer ? createAdminClient() : null;
  const signedProofs = proofAdmin ? await signProofUrls(proofAdmin, (listing.images ?? []).map((img) => img.url)) : new Map<string, string>();
  const imagesByKind = (kind: string) =>
    (listing.images ?? [])
      .filter((img) => img.kind === kind)
      .map((img) => signedProofs.get(img.url))
      .filter((u): u is string => !!u);
  const incomeImageUrls = imagesByKind("proof_of_income");
  const gaImageUrls = imagesByKind("google_analytics");
  const gscImageUrls = imagesByKind("search_console");
  const semrushImageUrls = imagesByKind("semrush");
  const ahrefsImageUrls = imagesByKind("ahrefs");
  const copyrightImageUrls = imagesByKind("copyright_notes");
  const copyrightNoteLines = (listing.copyrightNotes?.notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const topVideos = (listing.topVideos ?? []).filter((v) => v.title);

  // "Channel Analytics" panel (Sep 4 2026, renamed from "YouTube Channel
  // Overview" and moved to right after "Overview of the Channel" per a
  // same-day follow-up request) — auto-populated from the Channel URL (see
  // fetchYoutubeChannelOverview() in src/lib/youtube.ts). Renders whenever a
  // sync has completed at least once; the plain manual Channel Statistics
  // tiles in Quick Statistics above still show even without this, same
  // fallback reasoning as the Google Analytics section.
  const channelOverview = listing.channelOverview;
  const channelSinceYear = channelOverview?.channelCreatedOn ? new Date(`${channelOverview.channelCreatedOn}T00:00:00`).getFullYear() : undefined;
  const channelLastUpdated = channelOverview?.lastSyncedAt
    ? new Date(`${channelOverview.lastSyncedAt}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : undefined;

  // A section should render whenever there's anything to show for it — the
  // seller may have typed in manual numbers, uploaded proof screenshots, or
  // both. Gating solely on `listing.seo` being present hid sections (and
  // the screenshots inside them) whenever only images were uploaded with no
  // numeric fields filled in, since no listing_seo_data row gets written in
  // that case (see the form's handleSubmit).
  const hasGaData =
    !!listing.gaLiveStats ||
    gaImageUrls.length > 0 ||
    listing.seo?.gaTotalUsers !== undefined ||
    listing.seo?.gaNewUsers !== undefined ||
    listing.seo?.gaTotalPageViews !== undefined ||
    listing.seo?.gaAvgEngagementSeconds !== undefined;
  // 28 Dec 2026 (owner): Search Console connected by the seller: shown as
  // Connected like Google Analytics, numbers read daily, no screenshots needed.
  const gscConnAdmin = category?.hasSeoData ? createAdminClient() : null;
  const { data: gscConn } = gscConnAdmin
    ? await gscConnAdmin.from("listing_gsc_connections").select("status, site_url, last_synced_at, totals").eq("listing_id", listing.id).maybeSingle()
    : { data: null };
  // Matched live: the seller may have typed the website after connecting.
  const gscConnected = gscConn?.status === "active" && !!gscConn.site_url && gscSiteMatches(gscConn.site_url as string, listing.businessUrl);
  const gscSyncedAt = (gscConn?.last_synced_at as string | null) ?? null;
  const gscReport = (gscConn?.totals ?? null) as GscPanelReport | null;
  const gscLive = gscConnected && !!gscReport && Array.isArray(gscReport.daily);
  const hasGscData =
    gscImageUrls.length > 0 ||
    listing.seo?.gscTotalClicks !== undefined ||
    listing.seo?.gscTotalImpressions !== undefined ||
    listing.seo?.gscIndexedPages !== undefined ||
    listing.seo?.gscNonIndexedPages !== undefined ||
    listing.seo?.gscAvgCtr !== undefined;
  const hasSemrushData =
    semrushImageUrls.length > 0 ||
    listing.seo?.semrushAuthorityScore !== undefined ||
    listing.seo?.semrushTotalTraffic !== undefined ||
    listing.seo?.semrushTotalKeywords !== undefined ||
    listing.seo?.semrushTop10Keywords !== undefined ||
    listing.seo?.semrushTotalBacklinks !== undefined;
  const hasAhrefsData =
    ahrefsImageUrls.length > 0 ||
    listing.seo?.ahrefsDr !== undefined ||
    listing.seo?.ahrefsUr !== undefined ||
    listing.seo?.ahrefsReferringDomains !== undefined ||
    listing.seo?.ahrefsTotalKeywords !== undefined ||
    listing.seo?.ahrefsTotalBacklinks !== undefined;

  // Structured data (Section 13) — every field below comes straight from
  // this listing's own already-public data (the same values rendered on
  // the page). No invented SKU, brand, review, aggregate rating, price
  // validity date, inventory or seller identity.
  const listingUrl = `https://www.durqo.com/listing/${listing.slug}`;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.durqo.com" },
      { "@type": "ListItem", position: 2, name: "Marketplace", item: "https://www.durqo.com/buy" },
      { "@type": "ListItem", position: 3, name: category?.name ?? listing.categoryId, item: `https://www.durqo.com/buy/${listing.categoryId}` },
      { "@type": "ListItem", position: 4, name: listing.title, item: listingUrl },
    ],
  };

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    category: category?.name ?? listing.categoryId,
    description: listing.overview ? stripOverviewMarkup(listing.overview) : undefined,
    url: listingUrl,
    offers: {
      "@type": "Offer",
      price,
      priceCurrency: "USD",
      url: listingUrl,
      availability: listing.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
    },
  };

  // SoftwareApplication — only for the Android & iOS Apps category, and
  // only using rating/review-count fields that are genuinely present in
  // this listing's Quick Statistics (seller-entered, already shown on the
  // page below). Never fabricated when absent.
  const appRating = listing.quickStats.rating;
  const appReviews = listing.quickStats.total_reviews;
  const ratingValue = typeof appRating === "number" ? appRating : typeof appRating === "string" ? Number(appRating) : undefined;
  const reviewCount = typeof appReviews === "number" ? appReviews : typeof appReviews === "string" ? Number(appReviews) : undefined;
  const softwareApplicationJsonLd =
    listing.categoryId === "apps-tools"
      ? {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: listing.title,
          url: listingUrl,
          ...(typeof listing.quickStats.platform === "string" ? { operatingSystem: listing.quickStats.platform } : {}),
          offers: { "@type": "Offer", price, priceCurrency: "USD", url: listingUrl },
          ...(ratingValue && !Number.isNaN(ratingValue) && reviewCount && !Number.isNaN(reviewCount)
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue, reviewCount } }
            : {}),
        }
      : null;

  const titleWords = listing.title.trim().split(/\s+/);

  return (
    <main className="py-8 sm:py-10">
      {/* Nov 21, 2026: listing page view counter (admin "Most viewed listings"). */}
      {!isPreview && !isListingSeller && <ListingViewTracker listingId={listing.id} />}
      {/* Dec 23, 2026 ("page er background color ek rokom hobe… heading part
          khub e hijibiji"): one background for the whole page, and a calm
          heading: small breadcrumb, the title, then a single quiet meta line
          (category · verified · website) instead of three rows of pills. */}
      <Container>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
        {softwareApplicationJsonLd && (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd) }} />
        )}

        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-4 flex min-w-0 flex-wrap items-center gap-1.5 text-[0.8rem] text-ink-faint">
          <Link href="/" className="hover:text-ink">Home</Link>
          <ChevronRight size={12} />
          <Link href="/buy" className="hover:text-ink">Marketplace</Link>
          <ChevronRight size={12} />
          <Link href={`/buy/${listing.categoryId}`} className="hover:text-ink">{category?.name ?? listing.categoryId}</Link>
          {/* The title is right below, so phones skip repeating it here. */}
          <ChevronRight size={12} className="hidden sm:block" />
          {/* Dec 23, 2026 ("business title 5 word er beshi nah dekhanoi valo"):
              the breadcrumb shows at most the first 5 words of the title. */}
          <span className="hidden text-ink-soft sm:inline" title={listing.title}>
            {titleWords.length > 5 ? `${titleWords.slice(0, 5).join(" ")}…` : listing.title}
          </span>
        </nav>

        {isPreview && (
          <div className="mb-6 flex items-start gap-2.5 rounded-lg border border-gold/40 bg-gold-soft px-4 py-3 text-sm text-ink-soft">
            <Eye size={16} className="mt-0.5 shrink-0 text-ink-faint" />
            <span>
              <strong className="text-ink">Preview mode</strong> - this listing is currently {previewStatusPhrase[listing.rawStatus] ?? statusLabel(listing.rawStatus)} and isn&rsquo;t visible to buyers on the marketplace yet.
            </span>
          </div>
        )}

        <div className="mb-8 sm:mb-10">
          {/* Dec 23, 2026 ("title ta onek boro… only 5 words porjonto dekhabo
              tarpor..."): the heading shows the first 5 words then "…". The
              rest stays in the h1 for screen readers and search engines, and
              the full title is on hover. */}
          <h1 className="text-[1.9rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.4rem]" title={listing.title}>
            {titleWords.length > 5 ? (
              <>
                {titleWords.slice(0, 5).join(" ")}
                <span aria-hidden>…</span>
                <span className="sr-only"> {titleWords.slice(5).join(" ")}</span>
              </>
            ) : (
              listing.title
            )}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-soft">
            <Link href={`/buy/${listing.categoryId}`} className="inline-flex items-center gap-1.5 font-medium text-ink-soft hover:text-ink">
              {createElement(categoryIcon(listing.categoryId), { size: 15, className: "text-ink-faint", "aria-hidden": true })}
              {category?.name ?? listing.categoryId}
            </Link>
            {/* Dec 26, 2026: Verified only when the listing passes its
                checks (listings.is_verified); otherwise its real review
                status. Both link to the Verification panel below. */}
            {listing.isVerified ? (
              <>
                <span className="h-1 w-1 rounded-full bg-rule-strong" aria-hidden />
                <a href="#verification" className="inline-flex items-center gap-1 font-medium text-brand-hover hover:underline">
                  <BadgeCheck size={16} fill="#10B981" className="text-white" aria-hidden />
                  Verified listing
                </a>
              </>
            ) : verification?.reviewed ? (
              <>
                <span className="h-1 w-1 rounded-full bg-rule-strong" aria-hidden />
                <a href="#verification" className="font-medium text-ink-soft hover:underline">
                  Reviewed by Durqo
                </a>
              </>
            ) : null}
            {/* Step 4 (Dec 26 2026): Earning / Pre-revenue / Income not disclosed. */}
            {listing.earning && listing.status !== "sold" && (
              <>
                <span className="h-1 w-1 rounded-full bg-rule-strong" aria-hidden />
                <span className={`font-medium ${listing.earning === "earning" ? "text-[#047857]" : "text-ink-soft"}`}>{EARNING_LABEL[listing.earning]}</span>
              </>
            )}
            {listing.gaVerified && (
              <>
                <span className="h-1 w-1 rounded-full bg-rule-strong" aria-hidden />
                <span className="font-medium text-brand-hover">Google Analytics verified</span>
              </>
            )}
            {listing.status === "sold" && <Badge tone="dark">{SALE_OUTCOME_LABEL[listing.saleOutcome ?? "no_longer_available"]}</Badge>}
            {listing.businessUrl && (
              <>
                <span className="h-1 w-1 rounded-full bg-rule-strong" aria-hidden />
                <a
                  href={toHref(listing.businessUrl)}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-w-0 items-center gap-1 font-medium text-ink-soft underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                >
                  <span className="truncate">{fmtDisplayUrl(listing.businessUrl)}</span>
                  <ExternalLink size={13} className="shrink-0" />
                </a>
              </>
            )}
          </div>
        </div>

        {/*
          Mobile order request (Sep 2026): on small screens this grid
          collapses to a single implicit column, so items stack in DOM
          order. Splitting MAIN CONTENT into a "top" chunk (through
          Payment Terms) and a "bottom" chunk (FAQ + Comments), with the
          SIDEBAR in between, gives the desired mobile reading order —
          Payment Terms, then the price/action card + seller details,
          then FAQ, then Comments — while desktop's 2-column layout is
          unchanged: the grid's default row-major auto-placement puts
          MAIN CONTENT TOP and MAIN CONTENT BOTTOM in column 1 (stacked,
          same as before) and SIDEBAR in column 2, spanning both rows
          (lg:row-span-2) so its sticky behavior still tracks scroll
          across the full combined height of both main-content chunks,
          exactly as when it was one single grid row.
        */}
        <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:gap-8">
          {/* MAIN CONTENT — TOP (through Payment Terms). min-w-0 guards
              against the CSS Grid/Flexbox "automatic minimum size" bug: a
              grid/flex item's default min-width is its content's intrinsic
              (unwrapped) width, so one unbreakable/nowrap descendant deep
              inside this column (e.g. a truncated Top Performing Videos
              title) can otherwise force this whole column — and therefore
              the entire mobile single-column layout — wider than the
              viewport. Sep 5 2026: this exact bug shipped with the YouTube
              Channels "All-Time Top Performing Videos" section; fixed at
              the section/row level below, with this as defense-in-depth. */}
          <div className="min-w-0 flex flex-col gap-6">
            {/* Quick Stats */}
            {/* Android & iOS Apps replaces this heading with "App
                Statistics" (Design & Development New.pdf, "Update the Apps
                & Tools category to Android & iOS Apps" revision, Sep 5,
                2026) — the spec explicitly says "No need to show Quick
                Statistics. Instead of this, it will show App Statistics."
                Same underlying grid/data, just a different heading for
                this category. */}
            <SectionCard title={listing.categoryId === "apps-tools" ? "App Statistics" : "Quick Statistics"} icon={BarChart3}>
              <StatGrid
                colsDesktop={3}
                items={[
                  ...quickStatDisplayKeys.map((key: QuickStatKey) => {
                    // Age values (App Age, Business Age, Channel Age,
                    // Account Age, Website Age) are plain numbers of years
                    // in the DB, shown bare here ("2") unlike the
                    // marketplace grid/homepage spotlight, which already
                    // append " Year(s)" (see src/lib/format.ts's
                    // QUICK_STAT_YEARS / formatQuickStat — not used on this
                    // page). Sep 5, 2026 request ("Age Years e dekhabe" —
                    // show Age in years): append the same suffix here too,
                    // only when a value is actually set, so this stays
                    // consistent site-wide without disturbing the "skip
                    // this tile" behavior for undefined/"". Sep 19, 2026:
                    // spelled out "yrs" -> "Year"/"Years" (never
                    // abbreviated), singular for 1-or-under, plural above 1.
                    const raw = listing.quickStats[key];
                    const value = (key === "age" || key === "channel_age") && raw !== undefined && raw !== "" ? `${raw} ${Number(raw) <= 1 ? "Year" : "Years"}` : raw;
                    return { label: quickStatLabelOverrides[key] ?? QUICK_STAT_LABELS[key], value };
                  }),
                  // SaaS and AI Apps & Tools call this same field "Industry"
                  // with a shared curated option list (src/lib/industries.ts)
                  // — Design & Development New 1.pdf / New.pdf, Sep 5, 2026.
                  // Android & iOS Apps keeps the plain "Niche" label but has
                  // its own curated option list (src/lib/app-niches.ts).
                  {
                    label: INDUSTRY_ID_SPACE_CATEGORIES.has(listing.categoryId) ? "Industry" : "Niche",
                    value:
                      listing.niches.length > 0
                        ? listing.niches
                            .map((nid) =>
                              (INDUSTRY_ID_SPACE_CATEGORIES.has(listing.categoryId)
                                ? INDUSTRY_MAP[nid]
                                : listing.categoryId === "apps-tools"
                                  ? APP_NICHE_MAP[nid]
                                  : NICHE_MAP[nid]) ?? nid
                            )
                            .join(", ")
                        : undefined,
                  },
                  { label: "Asking Price", value: fmtUSD(price) },
                ]}
              />
            </SectionCard>

            {verification && <VerificationPanel v={verification} />}
            {showPassport && (
              <Link
                href={`/passport/${listing.slug}`}
                className="-mt-2 flex items-center gap-2 self-start rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm font-semibold text-ink hover:border-brand hover:text-brand-strong"
              >
                <FileCheck2 size={15} /> Business Passport: what Durqo checked, how and when
              </Link>
            )}

            {/* Overview */}
            <SectionCard
              title={
                listing.categoryId === "youtube-channels"
                  ? "Overview of the Channel"
                  : listing.categoryId === "websites"
                    ? "Overview of the Website"
                    : listing.categoryId === "social-media-accounts"
                      ? "Overview of the Account"
                      : listing.categoryId === "apps-tools"
                        ? "Overview of the App"
                        : listing.categoryId === "domains"
                          ? "Overview of the Domain"
                          : "Overview of the Business"
              }
              icon={Info}
            >
              {/* Sep 19, 2026 fix: the seller's Overview textarea is
                  multi-line (paragraph breaks the seller types in), but a
                  plain <p> collapses all of that into one run-on paragraph
                  (default CSS white-space: normal treats \n as a space) —
                  whitespace-pre-line keeps each line break the seller typed
                  as a real line break here, without needing to guess at a
                  single/double-newline paragraph convention. */}
              <OverviewText text={listing.overview} />
              {category?.note && (
                <p className="mt-4 rounded-lg border border-gold/40 bg-gold-soft px-4 py-3 text-sm text-ink-soft">{category.note}</p>
              )}
            </SectionCard>

            <GatedContent
              locked={locked}
              next={nextPath}
              heading="Sign up to see the full listing"
              body="Create a free account to view channel analytics, financial proof, traffic sources, buyer questions, and everything else included in this listing."
            >
            {/* Channel Analytics (formerly "YouTube Channel Overview") —
                YouTube Channels only, auto-filled from the Channel URL (Sep
                4 2026). Moved to right after "Overview of the Channel" and
                renamed to "Channel Analytics" per the user's follow-up
                request. A plain dot+text "Connected" indicator sits in the
                header — this section only renders at all once
                `channelOverview` has been fetched from the YouTube API, so
                "Connected" is unconditional here. */}
            {listing.categoryId === "youtube-channels" && channelOverview && (
              <SectionCard title="Channel Analytics" icon={LineChart} action={<ConnectedIndicator />} actionInline bodyClassName="p-0">
                <div className="flex flex-wrap items-center gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
                  {channelOverview.channelAvatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={channelOverview.channelAvatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full border border-rule-strong object-cover" />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{channelOverview.channelTitle || listing.title}</span>
                      {channelSinceYear && <Badge tone="neutral">Since {channelSinceYear}</Badge>}
                    </div>
                    {channelOverview.channelHandle && <p className="mono text-sm text-ink-faint">{channelOverview.channelHandle}</p>}
                  </div>
                </div>
                <div className="mt-5 px-5 pb-5 sm:px-6 sm:pb-6">
                  <StatGrid
                    colsDesktop={4}
                    items={[
                      { label: "Subscribers", value: listing.quickStats.subscribers },
                      { label: "Total Views", value: listing.quickStats.total_views },
                      { label: "Videos", value: listing.quickStats.total_videos },
                      { label: "Avg Views/Video", value: channelOverview.avgViewsPerVideo },
                      { label: "Recent Avg Views", value: channelOverview.recentAvgViews },
                      { label: "Engagement Rate", value: channelOverview.engagementRatePercent !== undefined ? `${channelOverview.engagementRatePercent}%` : undefined },
                      { label: "Avg Likes", value: channelOverview.recentAvgLikes },
                    ]}
                  />
                </div>
                {channelLastUpdated && <p className="px-5 py-4 text-xs text-ink-faint sm:px-6">This data was updated on {channelLastUpdated}.</p>}
              </SectionCard>
            )}

            {/* Dec 22, 2026 ("Channel analytics er nichei Copyright Notes r all
                time top performing videos thakbena?"): these two now sit
                directly under Channel Analytics. */}
            {/* Copyright Notes — YouTube Channels only (Design & Development
                New.pdf, Sep 4 2026). Renders whenever there's a note or a
                proof screenshot, same "don't gate on one field alone"
                reasoning as the GA/GSC/SEMrush/Ahrefs sections below. */}
            {listing.categoryId === "youtube-channels" && (copyrightNoteLines.length > 0 || copyrightImageUrls.length > 0) && (
              <SectionCard
                title="Copyright Notes"
                icon={CopyrightIcon}
                subtitle={
                  listing.copyrightNotes?.updatedOn
                    ? `Updated on ${new Date(`${listing.copyrightNotes.updatedOn}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
                    : undefined
                }
              >
                {copyrightNoteLines.length > 0 && (
                  <ul className="mb-4 list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
                    {copyrightNoteLines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}
                {copyrightImageUrls.length > 0 && <ProofGalleryButton label="Copyright Notes" images={copyrightImageUrls} />}
              </SectionCard>
            )}

            {/* Top Performing Videos — YouTube Channels only. Thumbnails are
                derived client-side from each video URL (see
                youtubeThumbnailUrl in src/lib/format.ts), not uploaded. */}
            {listing.categoryId === "youtube-channels" && topVideos.length > 0 && (
              <SectionCard title="All-Time Top Performing Videos" icon={PlayCircle} bodyClassName="min-w-0 p-0">
                <div className="flex min-w-0 flex-col">
                  {topVideos.map((v, i) => {
                    const thumb = youtubeThumbnailUrl(v.videoUrl);
                    const rowClass = clsx(
                      "flex min-w-0 items-center gap-3 px-5 py-3 transition-colors hover:bg-paper-sunk sm:px-6",
                      i < topVideos.length - 1 && "border-b border-rule"
                    );
                    const content = (
                      <>
                        <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-hover">{i + 1}</span>
                        <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md bg-paper-sunk">
                          {thumb && (
                            // eslint-disable-next-line @next/next/no-img-element -- external YouTube thumbnail URL, not a local /public asset
                            <img src={thumb} alt="" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">{v.title}</span>
                          <span className="mono mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-faint">
                            {v.views !== undefined && <span className="flex items-center gap-1"><Eye size={12} /> {fmtNumber(v.views)} views</span>}
                            {v.likes !== undefined && <span className="flex items-center gap-1"><ThumbsUp size={12} /> {fmtNumber(v.likes)} likes</span>}
                            {v.duration && <span className="flex items-center gap-1"><Clock size={12} /> {v.duration}</span>}
                            {v.publishedOn && <span className="flex items-center gap-1"><Calendar size={12} /> {v.publishedOn}</span>}
                          </span>
                        </span>
                      </>
                    );
                    return v.videoUrl ? (
                      <a key={i} href={v.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className={rowClass}>
                        {content}
                      </a>
                    ) : (
                      <div key={i} className={rowClass}>
                        {content}
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
            )}

            {/* Proof of Income */}
            <IncomeHistoryPanel data={incomeSeries} images={incomeImageUrls} connected={incomeConnected} />

            {/* Monthly Expenses. Nov 4, 2026 ("Monthly Expense data seller
                dibena oita live howar por No Expense dekhabe and amount 0
                dekhabe"): always shown; an empty list reads "No Expense, $0". */}
            <SectionCard title="Monthly Expenses" icon={Coins} bodyClassName="p-0">
              <div className="flex flex-col">
                {listing.monthlyExpenses.length > 0 ? (
                  <>
                    {listing.monthlyExpenses.map((e) => (
                      <div key={e.label} className="mono flex justify-between border-b border-rule px-5 py-3 text-sm sm:px-6">
                        <span className="text-ink-soft">{e.label}</span>
                        <span className="text-ink">{fmtUSD(e.amount)}</span>
                      </div>
                    ))}
                    {/* Nov 16, 2026 ("monthly expense e total monthly expense add
                        kore dekhabao"): sum of every expense row. */}
                    <div className="flex items-center justify-between bg-paper px-5 py-4 sm:px-6">
                      <span className="font-semibold text-ink">Total Monthly Expenses</span>
                      <span className="mono text-lg font-semibold text-ink">
                        {fmtUSD(listing.monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0))}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="mono flex justify-between px-5 py-3 text-sm sm:px-6">
                    <span className="text-ink-soft">No Expense</span>
                    <span className="text-ink">{fmtUSD(0)}</span>
                  </div>
                )}
              </div>
            </SectionCard>

            {/* Monetization Methods */}
            {listing.monetizationTypeIds.length > 0 && (
              <SectionCard title="Monetization Methods" icon={Layers}>
                <LabelGrid labels={listing.monetizationTypeIds.map((mid) => MONETIZATION_MAP[mid] ?? mid)} />
              </SectionCard>
            )}


            {/* Google Analytics Data — one card covers both cases. A seller
                who has connected their real GA4 account live (see
                src/components/GoogleAnalyticsLivePanel.tsx) gets that live,
                auto-updating panel, which is already its own complete card;
                the self-declared manual numbers and verification
                screenshots are hidden in that case so the page never shows
                two different sets of numbers for the same thing. A seller
                who hasn't connected live GA gets the manual data +
                screenshots instead, inside an equivalent card here. */}
            {category?.hasSeoData && hasGaData && (
              listing.gaLiveStats ? (
                <GoogleAnalyticsLivePanel listingId={listing.id} initialStats={listing.gaLiveStats} />
              ) : (
                <SectionCard
                  title="Google Analytics Data"
                  icon={TrendingUp}
                  subtitle="Engagement statistics, last 12 months"
                  action={
                    listing.gaVerified ? (
                      <span className="flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-hover">
                        <ShieldCheck size={12} /> Reviewed by Durqo
                      </span>
                    ) : undefined
                  }
                  bodyClassName="p-0"
                >
                  <div className="p-5 sm:p-6">
                    <StatGrid
                      colsDesktop={4}
                      items={[
                        { label: "Total Users", value: listing.seo?.gaTotalUsers },
                        { label: "New Users", value: listing.seo?.gaNewUsers },
                        { label: "Total Page Views", value: listing.seo?.gaTotalPageViews },
                        {
                          label: "Avg. Engagement Time",
                          value: listing.seo?.gaAvgEngagementSeconds ? `${Math.floor(listing.seo.gaAvgEngagementSeconds / 60)}m ${listing.seo.gaAvgEngagementSeconds % 60}s` : undefined,
                        },
                      ]}
                    />
                  </div>
                  <div className="border-t border-rule px-5 py-4 sm:px-6">
                    <ProofGalleryButton label="Google Analytics Data" images={gaImageUrls} count={3} />
                  </div>
                </SectionCard>
              )
            )}

            {/* SEO / Analytics data block — each of the three sub-sections
                below is gated on its own hasXData flag (numbers or proof
                screenshots), not on `listing.seo` as a whole, so e.g. an
                Ahrefs-only upload doesn't also require Search Console data
                to exist before its screenshots become visible. */}
            {category?.hasSeoData && gscLive && gscReport && (
              <GscLivePanel
                listingId={listing.id}
                initial={gscReport}
                indexedPages={listing.seo?.gscIndexedPages}
                nonIndexedPages={listing.seo?.gscNonIndexedPages}
              />
            )}
            {category?.hasSeoData && hasGscData && !gscLive && (
              <SectionCard
                title="Google Search Console Data"
                icon={Search}
                subtitle={
                  gscConnected
                    ? `Read from Google Search Console, last 12 months · updated daily${gscSyncedAt ? ` · last ${new Date(gscSyncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}`
                    : "Engagement statistics, last 12 months"
                }
                action={gscConnected ? <ConnectedIndicator /> : undefined}
                bodyClassName="p-0"
              >
                <div className="p-5 sm:p-6">
                  <StatGrid
                    colsDesktop={3}
                    items={[
                      { label: "Total Clicks", value: listing.seo?.gscTotalClicks },
                      { label: "Total Impressions", value: listing.seo?.gscTotalImpressions },
                      { label: "Indexed Pages", value: listing.seo?.gscIndexedPages },
                      { label: "Non-Indexed Pages", value: listing.seo?.gscNonIndexedPages },
                      { label: "Average CTR", value: listing.seo?.gscAvgCtr ? `${listing.seo.gscAvgCtr}%` : undefined },
                    ]}
                  />
                </div>
                {(!gscConnected || gscImageUrls.length > 0) && (
                  <div className="border-t border-rule px-5 py-4 sm:px-6">
                    <ProofGalleryButton label="Google Search Console Data" images={gscImageUrls} count={2} />
                  </div>
                )}
              </SectionCard>
            )}

            {category?.hasSeoData && hasSemrushData && (
              <SectionCard title="SEMrush Data" icon={Radar} bodyClassName="p-0">
                <div className="p-5 sm:p-6">
                  <StatGrid
                    colsDesktop={3}
                    items={[
                      { label: "Authority Score", value: listing.seo?.semrushAuthorityScore },
                      { label: "Total Traffic", value: listing.seo?.semrushTotalTraffic },
                      { label: "Total Keywords", value: listing.seo?.semrushTotalKeywords },
                      { label: "Top 10 Keywords", value: listing.seo?.semrushTop10Keywords },
                      { label: "Total Backlinks", value: listing.seo?.semrushTotalBacklinks },
                    ]}
                  />
                </div>
                <div className="border-t border-rule px-5 py-4 sm:px-6">
                  <ProofGalleryButton label="SEMrush Data" images={semrushImageUrls} count={2} />
                </div>
              </SectionCard>
            )}

            {category?.hasSeoData && hasAhrefsData && (
              <SectionCard title="Ahrefs Data" icon={Link2} bodyClassName="p-0">
                <div className="p-5 sm:p-6">
                  <StatGrid
                    colsDesktop={3}
                    items={[
                      { label: "DR Rating", value: listing.seo?.ahrefsDr },
                      { label: "UR Rating", value: listing.seo?.ahrefsUr },
                      { label: "Referring Domains", value: listing.seo?.ahrefsReferringDomains },
                      { label: "Total Keywords", value: listing.seo?.ahrefsTotalKeywords },
                      { label: "Total Backlinks", value: listing.seo?.ahrefsTotalBacklinks },
                    ]}
                  />
                </div>
                <div className="border-t border-rule px-5 py-4 sm:px-6">
                  <ProofGalleryButton label="Ahrefs Data" images={ahrefsImageUrls} count={2} />
                </div>
              </SectionCard>
            )}

            {/* Social Media */}
            {listing.socialStats.length > 0 && (
              <SectionCard title="Social Media Accounts" icon={Users}>
                <StatGrid colsDesktop={3} items={listing.socialStats.map((s) => ({ label: s.platform, value: s.followers, href: s.url }))} />
              </SectionCard>
            )}

            {/* Sales Includes */}
            <SectionCard title="Sale Includes" icon={Package}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EBEEF2] bg-[#F7F8FA] p-4">
                  <h5 className="mono mb-1.5 text-xs uppercase tracking-wide text-ink-faint">Assets</h5>
                  <p className="text-sm text-ink-soft">{listing.saleIncludesAssets}</p>
                </div>
                <div className="rounded-xl border border-[#EBEEF2] bg-[#F7F8FA] p-4">
                  <h5 className="mono mb-1.5 text-xs uppercase tracking-wide text-ink-faint">Post-sale support</h5>
                  <p className="text-sm text-ink-soft">{listing.saleIncludesSupport}</p>
                </div>
              </div>

              {/* Asset Transfer System v2's structured asset list (migration
                  036) — only shown once the seller has confirmed it
                  (assetsConfirmedAt set); an unconfirmed draft list is never
                  buyer-facing. Purely additive to the free-text summary
                  above, never a replacement for it. */}
              {listing.assetsConfirmedAt && listing.listingAssets.length > 0 && (
                <div className="mt-4 rounded-xl border border-rule bg-paper p-4">
                  <h5 className="mono mb-3 text-xs uppercase tracking-wide text-ink-faint">What&apos;s included, item by item</h5>
                  <ul className="flex flex-col gap-3">
                    {listing.listingAssets.map((a) => (
                      <li key={a.id} className="border-b border-rule pb-3 last:border-0 last:pb-0">
                        <p className="text-sm font-semibold text-ink">{a.name}</p>
                        {a.buyerReceives && <p className="mt-0.5 text-sm text-ink-soft">{a.buyerReceives}</p>}
                        {a.transferMethod && <p className="mt-0.5 text-xs text-ink-faint">Transfer method: {a.transferMethod}</p>}
                        {a.note && <p className="mt-0.5 text-xs text-ink-faint">{a.note}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </SectionCard>

            {/* Platform — Websites/E-commerce only (Sep 19, 2026 request,
                changed to multi-select same day): which platform(s) the
                business is built on (WordPress, Shopify, etc — see
                src/lib/business-platforms.ts), stored as a comma-separated
                string of ids and turned into display names here, same
                convention as the "platform" quick stat in map-listing.ts.
                Rendered as boxed tiles via LabelGrid — same "individually
                boxed tile" treatment as Monetization Methods below, per
                follow-up feedback (a plain comma-separated sentence read as
                too flat once there could be more than one value). Subtitle
                added same day (a second follow-up) so it reads clearly on
                its own without relying on the reader already knowing what
                "Platform" refers to here. Own SectionCard, immediately
                after Sale Includes, rather than folded into Quick
                Statistics — distinct from the unrelated "Platform"
                quick-stat tile Android & iOS Apps listings show. */}
            {(listing.categoryId === "websites" || listing.categoryId === "e-commerce") && listing.businessPlatform && (
              <SectionCard
                title="Platform"
                icon={Blocks}
                subtitle={listing.categoryId === "e-commerce" ? "This store is built on:" : "This website is built on:"}
              >
                <LabelGrid
                  labels={listing.businessPlatform
                    .split(",")
                    .map((id) => id.trim())
                    .filter(Boolean)
                    .map((id) => BUSINESS_PLATFORM_MAP[id] ?? id)}
                />
              </SectionCard>
            )}

            {/* Payment Terms — BDT-specific terms only, for Bangladesh-based
                buyers paying via SSLCommerz. Branched on the listing's
                server-side price (never a client-supplied value) against the
                same ONLINE_DEPOSIT_CAP the SSLCommerz checkout route actually
                charges against (src/lib/payment-terms.ts), so the copy can
                never drift from what checkout actually does. A price at
                exactly the cap takes the "full payment" branch (price > cap
                is false there), matching the same onlineChargeAmount()
                semantics that checkout route uses. Sep 11, 2026: this cap
                used to apply to Stripe checkout too, but per the merchant's
                request Stripe now always charges the full price in one
                payment — this section was already SSLCommerz-only (see the
                Sep 9 follow-up note below), so nothing here needed to change
                besides this comment.
                Sep 9 2026: reworded to the merchant's exact required copy
                for each bracket and to drop "Durqo's conversion margin"
                from buyer-facing text — see SslcommerzConfirmModal.tsx for
                the matching pre-payment confirmation copy. Sep 9 2026
                follow-up: removed the general/Stripe (USD) lead-in sentence
                per the merchant's request ("ei line dorkar nei") — this
                section is BDT/SSLCommerz-only now; Stripe's own checkout
                flow and copy elsewhere on the page are unchanged. Sep 9 2026
                2nd follow-up: with only one paragraph left, the old
                `max-w-[65ch]` line-length cap (sized for when this sat next
                to a second paragraph) left a large empty gap on the right of
                the card ("onek jaiga faka thaktche" — a lot of space stays
                empty). Dropped the cap so the paragraph fills the full card
                width like every other SectionCard's body text, and added
                `text-justify` so the now-wider lines get flush left AND
                right edges ("justify hobe") instead of a ragged right edge. */}
            <SectionCard title="Payment Terms" icon={CreditCard}>
              <p className="text-justify text-sm leading-relaxed text-ink-soft">
                {price > ONLINE_DEPOSIT_CAP
                  ? `Bangladesh-based buyers who choose to pay in BDT must pay the BDT equivalent of USD ${ONLINE_DEPOSIT_CAP.toLocaleString()} through SSLCommerz at checkout. Once the initial payment is confirmed, Durqo will email the buyer with instructions for paying the remaining balance by bank wire transfer, credit card, or debit card. The applicable exchange rate and exact BDT amount will be shown before payment is confirmed, and the purchase will be completed only after the full balance has been received and verified.`
                  : "Bangladesh-based buyers who choose to pay in BDT must pay the full purchase price through SSLCommerz at checkout. The applicable exchange rate and exact BDT amount will be shown before payment is confirmed. The purchase will be completed after the full payment has been received and verified."}
              </p>
            </SectionCard>
            </GatedContent>
          </div>

          {/* SIDEBAR — acquisition panel + seller details, sticky. Placed here
              (between MAIN CONTENT TOP and MAIN CONTENT BOTTOM) so mobile's
              single-column stacking reads Payment Terms → price/action card →
              seller details → FAQ → Comments; lg:row-span-2 keeps it spanning
              both main-content rows on desktop so it still sticks through the
              full page height, not just the "top" chunk's height.

              This card pair has been through three attempts (all Sep 2026)
              because two requirements were in tension: "stay visible while
              scrolling" (the original ask) and "the full text of both cards
              must always be readable" (every follow-up). Attempt 1 (Sep 8)
              and attempt 2 (Sep 9) kept the whole aside sticky behind a
              `max-h`/`overflow-y-auto` safety net sized off a hand-tuned
              `calc(100vh - ...)` budget — reasonable in theory, but the
              budget had to correctly out-guess *every* future content change
              (adding the 3rd "Buy Now — Escrow" button broke it once; a
              *discounted* listing's extra strikethrough-price line — only
              rendered when `discountedPrice` is set, so it wasn't in the
              case that got tested — broke it again) and every real viewport
              height, and even where the net caught the overflow correctly,
              scrolling inside a narrow strip nested inside a sticky element
              is genuinely easy to miss, which is exactly what "scroll korar
              somoi o" (even while scrolling) kept describing both times.

              Attempt 3 made only the acquisition card sticky and let the
              Seller card sit below it as plain in-flow content — no
              `max-h`, so its text could never be *clipped*. But normal-flow
              content directly below a sticky sibling gets scrolled *behind*
              it instead: past a certain scroll position the Seller card
              disappeared under the acquisition card's opaque background for
              the rest of the page, which is worse than clipped — not
              "hard to notice you can reach it," but unreachable without
              scrolling back up. Reverted.

              This 3rd fix keeps both cards sticky together as one unit
              (attempt 1/2's structure) — the only way to keep the Seller
              card on-screen for the entire page scroll — but stops trying to
              win the pixel-budget game: `top-4`/`max-h-[calc(100vh-2rem)]`
              give back the ~50px attempts 1/2 were reserving for a offset/
              margin that isn't load-bearing, so the pair now fits without
              any internal scrolling on most ordinary laptop screens even
              with a discount badge and all 4 buttons. Where a screen is
              short enough that the pair still doesn't fit, `overflow-y-auto`
              still catches it — but this time paired with the new
              `.sidebar-scroll` class (globals.css) that keeps that internal
              scrollbar permanently visible instead of relying on the
              default hidden/overlay OS scrollbar, so a viewer can *see*
              there's a scrollable box there before they ever try to scroll
              it — directly answering the "easy to miss" half of both prior
              reports. `lg:pb-4` still adds breathing room below the last
              line in that fallback case.

              THE ACTUAL BUG, found only after this 3rd fix still failed
              live-testing: `overflow-y-auto` here was never the thing
              failing — it never got the chance to run. This `<aside>` is a
              `flex flex-col`, and each card below is a flex item with its
              own `overflow-hidden` (only there to clip square corners to
              the card's `rounded-2xl`). Per the flexbox spec, a flex item's
              *automatic* minimum size — the floor the flex algorithm won't
              shrink it past — collapses to ~0 the moment the item (or its
              own box) has `overflow` other than `visible`. So once the pair
              was taller than `max-h`, the browser didn't overflow the
              `<aside>` and hand it to the scrollbar at all: it shrank the
              cards themselves — squeezing their box below their content's
              real height — and each card's *own* `overflow-hidden` then
              silently clipped whatever no longer fit, with no scrollbar
              anywhere, on either box. That's the actual mechanism behind
              every "ekhono thik hoini / scroll korle o dekha jasse na" (still
              not fixed / not visible even scrolling) report — there was
              never anything to scroll; the cards were being compressed.
              `shrink-0` on both card divs below is the fix: it stops
              flexbox from ever shrinking them, so once they no longer fit
              in `max-h`, the excess now correctly overflows the `<aside>`
              itself — which is what actually hands it to
              `overflow-y-auto`/`.sidebar-scroll` for the first time. Verified
              directly (not just visually): forcing a short `max-h` and
              scrolling the sidebar's own box now moves the Seller card's
              last line fully back within its bounds — before this, the
              same test left it clipped with the scroll position stuck at 0,
              i.e. nothing to scroll.

              Sep 9 2026 4th fix ("school korle jeno 2 ta card er full
              details e valo kore dekha jai, ekhon price ta dekha jassena" —
              while scrolling, both cards' full details should stay nicely
              visible; now the price isn't visible): once the fix above made
              `overflow-y-auto` genuinely work, scrolling the sidebar's own
              box to read the rest of the Seller card does what any normal
              scroll box does — it scrolls the price/buttons at the top out
              of view along with everything else. That's correct for a
              plain scroll box, but wrong for this one: the price and Buy
              Now buttons are the one thing on this page that should never
              have to be scrolled away to find. Fix: the acquisition card
              itself is now ALSO sticky (`lg:sticky lg:top-0`), nested
              inside the already-sticky/scrollable `<aside>`. `<aside>`'s
              `overflow-y-auto` makes it the acquisition card's nearest
              scrolling ancestor, so this sticky is scoped to *that* box,
              not the page — it only does anything during the internal
              fallback scroll from the fix above, and has zero effect on
              ordinary page scrolling (where `<aside>` isn't scrolling
              internally at all). Net effect: price + all 4 buttons stay
              pinned at the top of the sidebar the whole time, while the
              Seller card scrolls up underneath to reveal its full text —
              both requirements ("full details visible" and "price never
              disappears") satisfied at once, instead of trading one for the
              other. `z-10` keeps it painted above the Seller card as it
              slides past underneath.

              Sep 9 2026 5th fix ("fix hoini... now when i scrol the price is
              not visible" — reported on an ORDINARY page scroll, not the
              internal sidebar fallback the 4th fix targeted): reproduced by
              scrolling the actual page (not the sidebar's own box) past the
              point where `<aside>` becomes stuck. The site header
              (`Header.tsx`) is `sticky top-0 z-40 h-[72px]` — 72px tall. This
              `<aside>` was using `lg:top-4` (16px), so once stuck, its top
              edge sat only 16px from the viewport top: 56px of the
              acquisition card's price section rendered directly *underneath*
              the header, which paints above it (`z-40` vs. this card's
              `z-10`) and visually hid it — not clipped, not scrolled away,
              just covered by opaque header chrome. Every other sticky
              sidebar in this codebase already accounts for the header and
              was never touched by this bug: `DesktopFilterSidebar.tsx`
              (`md:top-24` / `md:max-h-[calc(100vh-7rem)]`) and both
              `TermsToc.tsx`/`PrivacyToc.tsx` (`top-24` /
              `max-h-[calc(100vh-7rem)]`) all clear the 72px header with a
              96px offset. This `<aside>` was the one place that didn't
              follow that convention. Fix: `lg:top-4` → `lg:top-24` and
              `lg:max-h-[calc(100vh-2rem)]` → `lg:max-h-[calc(100vh-7rem)]`,
              matching those three exactly. The inner acquisition card's
              `lg:top-0` is unchanged and still correct — it's relative to
              `<aside>`'s own box, not the viewport, so it just needs
              `<aside>` itself positioned below the header. */}
          <aside className="sidebar-scroll min-w-0 flex h-max flex-col gap-4 lg:sticky lg:top-24 lg:row-span-2 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pb-4">
            {/* 2026-09-19 follow-up: the price/Buy Now/Chat/Wishlist card and
                the Seller card are NOT gated — a signed-out visitor can see
                and compare pricing and seller details without an account.
                Only Buy Now / Chat actually require login, and that's
                already enforced by those buttons themselves. Login is gated
                on Channel Analytics/financials (main content) and Q&A/
                Comments (bottom block) instead — see those GatedContent
                wraps below. */}
            <div className="z-10 shrink-0 overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:sticky lg:top-0">
              {/* Dec 23, 2026 ("sold kora business e ei jaia te o seal chassi";
                  "ei seal tai rakho but price er position change korbana"): the
                  price stays centred exactly as before; sold listings get the
                  same green seal in the right corner of this box, clear of the
                  price and the buttons. */}
              <div className={`relative border-b border-rule px-5 py-3 text-center sm:px-6 ${showsSoldSeal(listing.saleOutcome) ? "flex min-h-[100px] flex-col items-center justify-center" : ""}`}>
                {listing.discountedPrice != null && listing.discountedPrice < listing.price && (
                  <div className="mono text-sm text-ink-faint line-through">{fmtUSD(listing.price)}</div>
                )}
                <div className="mono text-3xl font-bold text-ink">{fmtUSD(price)}</div>
                {showsSoldSeal(listing.saleOutcome) && (
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-[-12deg] drop-shadow-[0_6px_14px_rgba(4,120,87,0.18)]">
                    <SoldSeal size={84} />
                  </span>
                )}
              </div>
              {/* Step 20 (Dec 26, 2026): members only; nothing for anyone else. */}
              <MemberPriceHistory listingId={listing.id} viewerId={viewer?.id ?? null} />
              <div className="flex flex-col gap-1.5 px-5 py-3 sm:px-6">
                <BuyNowButton
                  listingId={listing.id}
                  title={listing.title}
                  price={price}
                  sold={listing.status === "sold"}
                  soldLabel={listing.saleOutcome ? SALE_OUTCOME_LABEL[listing.saleOutcome] : undefined}
                  preferBdt={viewerCountry === "BD"}
                  showEscrow={escrowConfirmed()}
                />
                {listing.status === "published" && (
                  <MakeOfferButton
                    listingId={listing.id}
                    asking={price}
                    signedIn={!!viewer}
                    isOwner={isListingSeller}
                    activeOffer={viewerOffer}
                  />
                )}
                <ChatWithSellerButton
                  sellerId={listing.seller.id}
                  listingId={listing.id}
                  listingTitle={listing.title}
                  listingMeta={category?.name ?? listing.categoryId}
                  priceLabel={fmtUSD(price)}
                />
                <WishlistButton listingId={listing.id} variant="full" />
                {listing.status === "published" && (
                  <Link
                    href="/ways-to-buy"
                    className="mt-1 text-center text-xs font-medium text-ink-soft underline-offset-2 hover:text-brand-strong hover:underline"
                  >
                    Buy Now or Make an Offer? See what each one needs
                  </Link>
                )}
              </div>
            </div>

            {/* 2026-09-20 redesign ("price and seller card ta ei rokom sundor
                kore color and design kora jai kina dekho"): swapped the old
                icon-badge + "Seller" heading for a circular initials avatar
                (no photo upload exists yet, so initials are the only
                identity art available) plus a "Verified Seller" pill in the
                header row itself — matching the reference screenshot's
                layout. The two verification lines and the stats below are
                the exact same underlying data as before, just restyled:
                active listings/completed sales move from stacked lines to a
                two-column stat block, and lifetime sales (not in the
                reference, but real data — dropping it would be a silent
                regression) gets its own small line rather than being folded
                into the completed-sales line like it used to be. */}
            <div className="shrink-0 overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="mono grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#0b1324] text-sm font-bold text-white">
                    {listing.seller.name
                      .split(" ")
                      .filter(Boolean)
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    {/* Nov 28, 2026 ("name er pashe link er moto thakbe jeno bujha
                        jay ei name e click korle profile dekha jabe"). */}
                    <Link
                      href={sellerProfilePath(listing.seller)}
                      title="View seller profile"
                      className="group inline-flex max-w-full items-center gap-0.5 font-semibold text-ink underline decoration-brand/50 decoration-2 underline-offset-4 transition-colors hover:text-brand-hover hover:decoration-brand"
                    >
                      <span className="truncate">{listing.seller.name}</span>
                      <ChevronRight size={15} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    {sellerCountryName && (
                      <div className="truncate text-sm text-ink-soft">
                        {sellerFlag && <span className="mr-1">{sellerFlag}</span>}
                        {sellerCountryName}
                      </div>
                    )}
                    {listing.seller.reviewCount > 0 && listing.seller.avgRating !== null && (
                      // Nov 28, 2026 ("eikhane reviews gulo dekhar bebostha kore
                      // dite paro"): the rating opens the reviews on the seller's
                      // public profile.
                      <Link
                        href={`${sellerProfilePath(listing.seller)}#reviews`}
                        className="mt-0.5 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-brand-hover"
                        title="Read buyer reviews"
                      >
                        <Star size={13} className="fill-gold text-gold" />
                        <span className="mono font-semibold text-ink">{listing.seller.avgRating.toFixed(1)}</span>
                        <span className="text-brand-hover underline decoration-brand/40 underline-offset-2">
                          ({listing.seller.reviewCount} review{listing.seller.reviewCount === 1 ? "" : "s"})
                        </span>
                      </Link>
                    )}
                  </div>
                </div>
                {listing.seller.isVerified && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand-hover">
                    <ShieldCheck size={12} />
                    Verified Seller
                  </span>
                )}
              </div>
              <div className="px-5 py-3 sm:px-6">
                <div className="flex flex-col gap-1.5">
                  {listing.seller.isVerified ? (
                    <div className="flex items-center gap-1.5 text-sm text-brand-hover">
                      <ShieldCheck size={15} />
                      {listing.seller.verificationMethod === "passport"
                        ? "Passport verified"
                        : listing.seller.verificationMethod === "national_id"
                          ? "National ID verified"
                          : listing.seller.verificationMethod === "driving_license"
                            ? "Driving license verified"
                            : listing.seller.verificationMethod === "birth_certificate"
                              ? "Birth certificate verified"
                              : "Identity verified"}
                    </div>
                  ) : (
                    <div className="text-sm text-ink-faint">Identity not yet verified</div>
                  )}
                  {listing.seller.emailVerified ? (
                    <div className="flex items-center gap-1.5 text-sm text-brand-hover">
                      <MailCheck size={15} />
                      Email verified
                    </div>
                  ) : (
                    <div className="text-sm text-ink-faint">Email not yet verified</div>
                  )}
                </div>
                {/* Nov 28, 2026 ("ei part tar design aro sundor koro, color and
                    others"): the seller's numbers as three small tiles, and a
                    friendlier member-since line. Same data as before. */}
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-rule pt-4">
                  {[
                    { icon: Package, value: String(listing.seller.activeListingsCount), label: `Active listing${listing.seller.activeListingsCount === 1 ? "" : "s"}` },
                    { icon: CheckCircle2, value: String(listing.seller.totalSales), label: `Completed sale${listing.seller.totalSales === 1 ? "" : "s"}` },
                    { icon: TrendingUp, value: fmtUSD(listing.seller.lifetimeSalesAmount), label: "Lifetime sales" },
                  ].map((t) => (
                    <div key={t.label} className="flex min-w-0 flex-col items-center rounded-xl border border-rule bg-gradient-to-b from-paper-sunk/70 to-paper px-1.5 py-3 text-center">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-soft text-brand-hover">
                        <t.icon size={14} />
                      </span>
                      <span className="mt-1.5 max-w-full truncate text-lg font-bold leading-tight tabular-nums text-ink">{t.value}</span>
                      <span className="mt-0.5 text-[0.68rem] leading-tight text-ink-faint">{t.label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-paper-sunk/60 px-3 py-2 text-xs text-ink-soft">
                  <Calendar size={13} className="shrink-0 text-brand-hover" />
                  Member since{" "}
                  <span className="font-semibold text-ink">
                    {listing.seller.memberSince
                      ? new Date(`${listing.seller.memberSince}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
                      : "-"}
                  </span>
                </div>
                {/* Nov 28, 2026: public seller profile (src/app/seller/[id]). */}
                {/* Nov 28, 2026 ("view seller profile er color and background
                    color sundor koro"): soft green button with icons. */}
                <Link
                  href={sellerProfilePath(listing.seller)}
                  className="group mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rule-strong bg-paper-raised px-4 py-2.5 text-sm font-semibold text-ink transition-all hover:border-ink/30 hover:bg-[#F7F8FA]"
                >
                  <UserRound size={16} />
                  View seller profile
                  <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </aside>

          {/* MAIN CONTENT — BOTTOM (Questions & Answers, then Comments).
              min-w-0 for the same grid-overflow-guard reason as MAIN CONTENT
              TOP above.

              Sep 9, 2026: these used to be two separate cards, then got
              merged into one "FAQ with Seller" card (seller-authored FAQ
              pairs on top of the live comment feed) per that day's request.
              Split back into two separate cards on 2026-09-13, per the site
              owner: seller-authored Q&A (`listing.faqs`, still a plain
              accordion — see QaListEditor.tsx for how sellers write these)
              gets its own "Questions & Answers" card, and the live
              question/reply feed (CommentsPanel — see
              src/lib/actions/comments.ts for the postComment() Server
              Action it calls) is its own "Comments" card, renamed from
              "FAQ with Seller". Posting a question still requires login (a
              dead-end "Log in to leave a comment" link otherwise); replying
              is restricted to the listing's own seller, enforced
              server-side, not just hidden in the UI. A new top-level
              question still emails the seller and shows up on their
              /dashboard/seller/questions page — see dashboard-nav.ts and
              that page.

              2026-09-19 follow-up ("questioins & answers ta diye arekta
              korar dorkar nei" — no need to make another [gate] for
              Questions & Answers): this block used to be its own
              `<GatedContent>` with a second "sign up to see questions &
              answers" CTA card, so a signed-out visitor saw two separate
              overlay cards on one page (one after Overview, one down here).
              `showOverlay={false}` keeps this section blurred — the page
              still reads as one continuous locked section all the way down
              — without repeating the CTA; the one overlay from the gate
              above (MAIN CONTENT TOP) already covers the whole listing. */}
          <div className="min-w-0 flex flex-col gap-6">
            <GatedContent locked={locked} next={nextPath} showOverlay={false}>
            {listing.faqs.length > 0 && (
              <SectionCard title="Questions & Answers" icon={HelpCircle} bodyClassName="p-0">
                <div className="px-5 sm:px-6">
                  <FaqAccordion items={listing.faqs} />
                </div>
              </SectionCard>
            )}
            <SectionCard title="Comments" icon={MessageCircle} bodyClassName="p-0">
              <CommentsPanel
                listingId={listing.id}
                comments={listing.comments}
                isSeller={isListingSeller}
                loggedIn={!!viewer}
                viewerId={viewer?.id}
              />
            </SectionCard>
            </GatedContent>
          </div>
        </div>
      </Container>
    </main>
  );
}
