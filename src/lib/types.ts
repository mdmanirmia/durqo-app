export interface MonthlyStat {
  month: string;        // "2026-01"
  income?: number;
  gaTotalUsers?: number;
  gaPageViews?: number;
}

export interface NamedValue {
  name: string;
  users: number;
}

export interface SeoData {
  gaTotalUsers?: number;
  gaNewUsers?: number;
  gaTotalPageViews?: number;
  gaAvgEngagementSeconds?: number;
  gaEngagementRate?: number;
  gaTopChannels?: NamedValue[];
  gaTopCountries?: NamedValue[];
  gaTopDevices?: NamedValue[];
  gscTotalClicks?: number;
  gscTotalImpressions?: number;
  gscIndexedPages?: number;
  gscNonIndexedPages?: number;
  gscAvgCtr?: number;
  semrushAuthorityScore?: number;
  semrushTotalTraffic?: number;
  semrushTotalKeywords?: number;
  semrushTop10Keywords?: number;
  semrushTotalBacklinks?: number;
  ahrefsDr?: number;
  ahrefsUr?: number;
  ahrefsReferringDomains?: number;
  ahrefsTotalKeywords?: number;
  ahrefsTotalBacklinks?: number;
}

export interface Expense {
  label: string;
  amount: number;
}

export interface SocialStat {
  platform: string;
  followers: number;
  // Link to the platform page itself (e.g. the actual Instagram profile
  // URL) — optional so rows saved before this field existed still work;
  // the public listing page simply doesn't render a link for those.
  url?: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface CommentItem {
  id: string;
  author: string;
  // The comment row's own author_id (raw auth uid) — already public via
  // comments_select_all's RLS, so exposing it here isn't a new leak. Lets a
  // client component (CommentsPanel) tell whether the *current viewer* is
  // the original asker, e.g. to show a "Reply" control on their own question
  // once the seller has answered it (Sep 10, 2026 buyer-can-reply-too
  // request). Optional for the same reason as isSeller below.
  authorId?: string;
  // True when this comment's author is the listing's own seller — lets the
  // UI show "<name> (Seller)" so a buyer reading the thread can tell the
  // seller's own reply apart from another buyer's question at a glance
  // (Sep 10, 2026 request). Optional so the bundled mock listings (which
  // predate this field) don't all need updating — omitted just means "not
  // the seller", same as explicit false.
  isSeller?: boolean;
  body: string;
  createdAt: string;
  replies?: CommentItem[];
}

export type ListingImageKind =
  | "cover"
  | "gallery"
  | "proof_of_income"
  | "google_analytics"
  | "search_console"
  | "semrush"
  | "ahrefs"
  | "copyright_notes";

export interface ListingImage {
  url: string;
  kind: ListingImageKind;
}

// YouTube Channels category only (Design & Development New.pdf, Sep 4
// 2026): free-text copyright-strike/claim notes plus an auto-stamped "last
// updated" date, shown alongside its own proof-screenshot gallery
// (kind: "copyright_notes" above).
export interface CopyrightNotes {
  notes: string;
  updatedOn: string; // "YYYY-MM-DD"
}

// YouTube Channels category only — up to 5 per listing, ordered by rank.
// `videoUrl` doubles as the source for a derived thumbnail (see
// youtubeThumbnailUrl() in src/lib/format.ts) rather than a separate upload.
export interface TopVideo {
  title: string;
  videoUrl?: string;
  views?: number;
  likes?: number;
  duration?: string;
  publishedOn?: string; // "YYYY-MM-DD"
}

// YouTube Channels category only — powers the public "YouTube Channel
// Overview" panel on the listing page, auto-filled from the Channel URL via
// the YouTube Data API v3 (src/lib/youtube.ts's fetchYoutubeChannelOverview()).
// avgViewsPerVideo is a lifetime average (totalViews / totalVideos); the
// three "recent" fields are derived from the channel's last (up to) 10
// uploads at sync time. Fields the API didn't return (e.g. a hidden
// subscriber count) come through as null/undefined and the stat card is
// simply omitted from the panel.
export interface ChannelOverview {
  channelTitle: string;
  channelHandle?: string;
  channelAvatarUrl?: string;
  channelCreatedOn?: string; // "YYYY-MM-DD"
  avgViewsPerVideo?: number;
  recentAvgViews?: number;
  recentAvgLikes?: number;
  engagementRatePercent?: number;
  lastSyncedAt: string;
}

export interface SellerInfo {
  id: string;
  // Readable public profile slug (profiles.seller_slug), e.g. "najla-tahseen".
  slug?: string;
  name: string;
  location?: string;
  // ISO 3166-1 alpha-2 code (e.g. "BD"), from the seller's Account Details
  // page — see src/lib/countries.ts for the option list and the
  // countryFlagEmoji()/countryName() helpers used to render it.
  country?: string;
  isVerified: boolean;
  verificationMethod?: "passport" | "national_id" | "driving_license" | "birth_certificate";
  // Whether the seller's own account email is confirmed (Supabase
  // auth.users.email_confirmed_at) — separate from `isVerified`, which is
  // the identity-document (passport/national ID/license) review above.
  emailVerified: boolean;
  // How many of this seller's listings are currently live (status =
  // "published") on the marketplace right now.
  activeListingsCount: number;
  totalSales: number;
  // Lifetime dollar total of this seller's completed sales (sum of
  // orders.amount for orders that have actually collected payment —
  // see mapSeller() for exactly which order statuses count).
  lifetimeSalesAmount: number;
  // Mutual buyer/seller reviews (Sep 24, 2026 — 057_order_reviews.sql).
  // Aggregated from buyers' reviews of this seller only, and only once
  // each review has cleared its double-blind reveal window — see
  // get_seller_review_stats(). avgRating is null (never 0) when
  // reviewCount is 0, so callers can tell "no reviews yet" apart from
  // "reviewed as 0 stars" (which can't happen — ratings are 1-5).
  reviewCount: number;
  avgRating: number | null;
  memberSince: string;
}

export interface Listing {
  id: string;
  // Human-readable permalink (durqo.com/listing/<slug>) — see src/lib/slug.ts.
  // Set once at creation from the title and never regenerated, so it stays
  // stable even after the title is edited later.
  slug: string;
  categoryId: string;
  title: string;
  businessUrl?: string;
  location?: string;
  price: number;
  discountedPrice?: number;
  businessAgeYears?: number;
  overview: string;
  monthlyExpenses: Expense[];
  monetizationTypeIds: string[];
  saleIncludesAssets: string;
  saleIncludesSupport: string;
  // Asset Transfer System v2's structured asset list (migration 036) —
  // shown alongside, never replacing, saleIncludesAssets above. Only
  // rendered on the public listing page once assetsConfirmedAt is set —
  // an unconfirmed draft list is only visible to the seller/admin editing
  // it, never to buyers.
  listingAssets: { id: string; name: string; buyerReceives: string; transferMethod: string; note: string }[];
  assetsConfirmedAt?: string;
  isVerified: boolean;
  status: "published" | "sold";
  // Which kind of closed listing (only set when status is "sold"); see src/lib/sale-outcome.ts.
  saleOutcome?: import("./sale-outcome").SaleOutcome;
  // Sep 21, 2026 (preview system): `status` above is deliberately narrowed
  // to just "published" | "sold" everywhere (see mapListing's comment on it)
  // so every public-facing surface that reads it — marketplace cards, the
  // Sold badge on this exact listing page, etc. — never has to special-case
  // draft/pending_review/archived. `rawStatus` is the actual, unfiltered
  // `listings.status` column value, kept alongside it purely so the listing
  // detail page can show a "Preview mode" banner for the one case that
  // needs the real value: a seller or admin looking at their own
  // not-yet-public listing.
  rawStatus: string;
  views: number;
  createdAt: string;
  // Google Analytics verification (Motion Invest / Flippa style — manual GA
  // "Viewer" access review, not an OAuth/API integration). The seller still
  // types in every GA/GSC/SEMrush/Ahrefs number below as before; these three
  // fields are a trust layer on top of that data, not a replacement for it.
  gaAccessConfirmed: boolean;
  loomVideoUrl?: string;
  gaVerified: boolean;
  /** Admin-confirmed revenue status (verification framework, Dec 26 2026). */
  revenueStatus?: "revenue" | "pre_revenue" | "not_disclosed" | null;
  /** Step 4 (Dec 26 2026): Earning / Pre-revenue / Income not disclosed (src/lib/earning-status.ts). */
  earning?: "earning" | "pre_revenue" | "not_disclosed";
  // Same self-declared trust layer as gaAccessConfirmed above, but for
  // Google Search Console's "Restricted access" user grant (Sep 19, 2026).
  gscAccessConfirmed: boolean;
  // Websites/E-commerce only: which platform(s) the business is built on
  // (WordPress, Shopify, etc — see src/lib/business-platforms.ts). Stored
  // as a comma-separated string of option ids (multi-select); optional/null
  // when unset or not applicable to this listing's category.
  businessPlatform?: string | null;
  // Seller-picked niche tags (src/lib/niches.ts) — shown as an extra tile in
  // the published listing's Quick Statistics grid when non-empty.
  niches: string[];

  quickStats: Partial<Record<string, number | string>>;
  monthlyStats: MonthlyStat[];
  seo?: SeoData;
  socialStats: SocialStat[];
  faqs: FaqItem[];
  comments: CommentItem[];
  seller: SellerInfo;
  // Seller-uploaded verification screenshots (proof of income, GA/GSC/SEMrush/
  // Ahrefs), grouped by `kind` for the "View Images" lightboxes. Optional so
  // the bundled mock listings (which predate real Storage uploads) don't all
  // need updating — absent/empty just means the lightbox shows a placeholder.
  images?: ListingImage[];
  // Real, live Google Analytics 4 connection (OAuth-based — see
  // src/lib/google-analytics.ts), the Flippa-style feature on top of the
  // Motion-Invest-style manual fields above. Present only once a seller has
  // connected and a sync has completed at least once; the listing page
  // falls back to the manual GA section above when this is absent.
  gaLiveStats?: GaLiveStats;
  // YouTube Channels category only — both optional so every other category
  // (and the bundled mock listings, which predate these fields) needs no
  // changes; absent/empty just means neither section renders.
  copyrightNotes?: CopyrightNotes;
  topVideos?: TopVideo[];
  channelOverview?: ChannelOverview;
}

export interface GaLiveStats {
  dateRangeLabel: string;
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
  bounceRate: number; // percent, 0-100
  avgSessionSeconds: number;
  dailyPageViews: { date: string; value: number }[];
  trafficAcquisition: { channel: string; sessions: number }[];
  // Optional so this file's GitHub-web-upload commit can land independently
  // from google-analytics.ts, map-listing.ts, and the panel component in any
  // order without a transient inconsistent-commit build failure (same reason
  // these are optional on Ga4ReportSummary in src/lib/google-analytics.ts).
  sessionSources?: { source: string; sessions: number }[];
  trafficByCountry?: { country: string; sessions: number }[];
  topPages?: { path: string; views: number; visitors?: number }[];
  lastSyncedAt: string;
}
