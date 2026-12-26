import { getGenuineCompletedSales } from "@/lib/data/genuine-sales";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { BadgeCheck, Calendar, MailCheck, Package, ShieldCheck, Star, Store, TrendingUp } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSellerPublicListings } from "@/lib/data/listings.server";
import ListingCard from "@/components/ListingCard";
import MessageSellerButton from "@/components/MessageSellerButton";
import { sellerProfilePath } from "@/lib/seller-url";
import { fmtUSD } from "@/lib/format";
import { countryFlagEmoji, countryName } from "@/lib/countries";

// Nov 28, 2026 ("Public seller der profile dekhte parbe, k ki review
// diyeche dekhte parbe, ki ki business list ache dekhte parbe and ki ki
// sell koreche dekhte parbe etc, verified kina, kobe join koreche etc but
// email dekhte parbena"): a public page per seller, linked from the Seller
// card on every listing.
//
// What it shows is limited to what is already public elsewhere or the
// owner asked to make public: name, country, verification method, email
// verified (yes/no only, never the address), member since, the seller's
// published and sold listings, completed-sales count and total (already on
// the listing Seller card), and buyer reviews of this seller.
//
// Reviews follow the same rules as get_seller_review_stats() (migration
// 057): only buyer -> seller reviews, never hidden ones, and only once the
// double-blind reveal has happened (the seller also reviewed that order, or
// 14 days have passed since it completed). The reviewer shows as first
// name + last initial. Seller -> buyer reviews stay private as before.
//
// Read through the service-role client (orders, auth email-confirmed flag
// and reviews are not readable under RLS), returning only the fields above.
// Blocked accounts and accounts with no public listing (plain buyers) 404.

type PublicReview = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewer: string;
  reviewerCountry: string | null;
  listingTitle: string | null;
  listingSlug: string | null;
};

const VERIFICATION_LABEL: Record<string, string> = {
  passport: "Passport verified",
  national_id: "National ID verified",
  driving_license: "Driving license verified",
  birth_certificate: "Birth certificate verified",
};

function shortName(full: string | null | undefined) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Buyer";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function fmtMonth(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Dec 5, 2026: the URL segment is the readable name slug
// (profiles.seller_slug, migration 070), e.g. /seller/najla-tahseen. Old
// /seller/<uuid> links still resolve here and the page redirects them.
const loadSeller = cache(async (param: string) => {
  const key = decodeURIComponent(param).toLowerCase();
  const isUuid = UUID_RE.test(key);
  if (!isUuid && !/^[a-z0-9-]{1,80}$/.test(key)) return null;
  const admin = createAdminClient();
  if (!admin) return null;

  const { data: profile } = await admin
    .from("profiles")
    .select("id, seller_slug, full_name, country, is_verified, verification_method, is_active, created_at")
    .eq(isUuid ? "id" : "seller_slug", key)
    .maybeSingle();
  if (!profile || profile.is_active === false) return null;
  const id = profile.id as string;

  const listings = await getSellerPublicListings(id);
  if (listings.length === 0) return null;

  const [{ data: authData }, { data: completed }, { data: rawReviews }] = await Promise.all([
    admin.auth.admin.getUserById(id),
    getGenuineCompletedSales(admin, id).then((data) => ({ data })),
    admin
      .from("order_reviews")
      .select("id, order_id, reviewer_id, rating, comment, created_at")
      .eq("reviewee_id", id)
      .eq("reviewer_role", "buyer")
      .is("hidden_at", null)
      .order("created_at", { ascending: false }),
  ]);

  // Double-blind reveal (same rule as get_seller_review_stats()).
  const orderIds = [...new Set((rawReviews ?? []).map((r) => r.order_id as string))];
  const [{ data: sellerSide }, { data: reviewOrders }] = await Promise.all([
    orderIds.length
      ? admin.from("order_reviews").select("order_id").in("order_id", orderIds).eq("reviewer_role", "seller")
      : Promise.resolve({ data: [] as { order_id: string }[] }),
    orderIds.length
      ? admin.from("orders").select("id, listing_id, completed_at").in("id", orderIds)
      : Promise.resolve({ data: [] as { id: string; listing_id: string; completed_at: string | null }[] }),
  ]);
  const sellerReviewed = new Set((sellerSide ?? []).map((r) => r.order_id as string));
  const orderById = new Map((reviewOrders ?? []).map((o) => [o.id as string, o]));
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const revealed = (rawReviews ?? []).filter((r) => {
    if (sellerReviewed.has(r.order_id as string)) return true;
    const done = orderById.get(r.order_id as string)?.completed_at as string | null | undefined;
    return !!done && new Date(done).getTime() < cutoff;
  });

  const reviewerIds = [...new Set(revealed.map((r) => r.reviewer_id as string))];
  const listingIds = [...new Set(revealed.map((r) => orderById.get(r.order_id as string)?.listing_id as string).filter(Boolean))];
  const [{ data: reviewers }, { data: reviewedListings }] = await Promise.all([
    reviewerIds.length
      ? admin.from("profiles").select("id, full_name, country").in("id", reviewerIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null; country: string | null }[] }),
    listingIds.length
      ? admin.from("listings").select("id, title, slug, status").in("id", listingIds)
      : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null; status: string }[] }),
  ]);
  const reviewerById = new Map((reviewers ?? []).map((p) => [p.id as string, p]));
  const listingById = new Map((reviewedListings ?? []).map((l) => [l.id as string, l]));

  const reviews: PublicReview[] = revealed.map((r) => {
    const who = reviewerById.get(r.reviewer_id as string);
    const l = listingById.get(orderById.get(r.order_id as string)?.listing_id as string);
    const listingPublic = l && (l.status === "published" || l.status === "sold");
    return {
      id: r.id as string,
      rating: Number(r.rating),
      comment: (r.comment as string | null) ?? null,
      createdAt: r.created_at as string,
      reviewer: shortName(who?.full_name as string | null),
      reviewerCountry: (who?.country as string | null) ?? null,
      listingTitle: listingPublic ? (l.title as string) : null,
      listingSlug: listingPublic ? ((l.slug as string | null) ?? null) : null,
    };
  });

  return {
    id,
    slug: (profile.seller_slug as string | null) ?? null,
    name: (profile.full_name as string | null)?.trim() || "Durqo seller",
    country: (profile.country as string | null) ?? null,
    isVerified: !!profile.is_verified,
    verificationMethod: (profile.verification_method as string | null) ?? null,
    emailVerified: !!authData?.user?.email_confirmed_at,
    memberSince: profile.created_at as string,
    completedSales: (completed ?? []).length,
    lifetimeSales: (completed ?? []).reduce((n, o) => n + Number(o.amount), 0),
    active: listings.filter((l) => l.status !== "sold"),
    // Genuine Durqo sales plus the legacy sold listings (migrations 096/097).
    sold: listings.filter((l) => l.status === "sold" && (l.saleOutcome === "sold_on_durqo" || l.saleOutcome === "sold_legacy")),
    reviews,
    avgRating: reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : null,
  };
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const seller = await loadSeller(id);
  if (!seller) return { title: "Seller not found | Durqo", robots: { index: false } };
  return {
    title: `${seller.name} - Seller on Durqo`,
    description: `${seller.name}'s listings, completed sales and buyer reviews on Durqo.`,
    alternates: { canonical: `https://www.durqo.com${sellerProfilePath(seller)}` },
  };
}

export default async function SellerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const seller = await loadSeller(id);
  if (!seller) notFound();
  // Old /seller/<uuid> (or differently-cased) links go to the readable URL.
  if (seller.slug && id !== seller.slug) permanentRedirect(sellerProfilePath(seller));

  const flag = countryFlagEmoji(seller.country);
  const country = countryName(seller.country);
  const stats = [
    { icon: Package, label: "Active listings", value: String(seller.active.length) },
    { icon: Store, label: "Completed sales", value: String(seller.completedSales) },
    { icon: TrendingUp, label: "Lifetime sales", value: fmtUSD(seller.lifetimeSales) },
    {
      icon: Star,
      label: "Buyer rating",
      value: seller.avgRating !== null ? `${seller.avgRating.toFixed(1)} / 5` : "No reviews yet",
    },
  ];

  return (
    <main className="dash-bg min-h-screen">
      <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
        {/* Header */}
        <section className="relative overflow-hidden rounded-3xl bg-[#0B1324] px-5 py-6 text-white shadow-[0_20px_50px_-24px_rgba(11,19,36,0.6)] md:px-8 md:py-8">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-2xl font-bold text-[#0B1324]">
              {initials(seller.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.78rem] font-semibold tracking-wide text-emerald-300">Seller on Durqo</p>
              <h1 className="mt-1 text-[1.75rem] font-bold leading-tight tracking-[-0.025em] text-white md:text-[2.2rem]">{seller.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-white/70">
                {country && (
                  <span>
                    {flag && <span className="mr-1">{flag}</span>}
                    {country}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={14} /> Member since {fmtMonth(seller.memberSince)}
                </span>
                {seller.avgRating !== null && (
                  <span className="inline-flex items-center gap-1.5 text-amber-200">
                    <Star size={14} className="fill-current" /> {seller.avgRating.toFixed(1)} ({seller.reviews.length} review
                    {seller.reviews.length === 1 ? "" : "s"})
                  </span>
                )}
              </div>
              <div className="mt-4 empty:hidden">
                <MessageSellerButton sellerId={seller.id} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:flex-col md:items-end">
              {seller.isVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/25">
                  <ShieldCheck size={14} /> Verified Seller
                </span>
              ) : (
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/70 ring-1 ring-inset ring-white/15">Identity not yet verified</span>
              )}
              {seller.isVerified && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 ring-1 ring-inset ring-white/10">
                  <BadgeCheck size={14} /> {VERIFICATION_LABEL[seller.verificationMethod ?? ""] ?? "Identity verified"}
                </span>
              )}
              {seller.emailVerified && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 ring-1 ring-inset ring-white/10">
                  <MailCheck size={14} /> Email verified
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
                <s.icon size={15} /> {s.label}
              </div>
              <div className="mt-2 truncate text-[1.45rem] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink">{s.value}</div>
            </div>
          ))}
        </div>

        {/* Reviews */}
        <section id="reviews" className="mt-8 scroll-mt-24">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-[-0.015em] text-ink">Buyer reviews</h2>
            {seller.reviews.length > 0 && <span className="text-sm text-ink-faint">{seller.reviews.length} total</span>}
          </div>
          {seller.reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-rule-strong bg-paper-raised px-6 py-10 text-center text-sm text-ink-faint">
              No buyer reviews yet. Reviews appear here after a completed sale.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {seller.reviews.map((r) => (
                <article key={r.id} className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${r.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={16} className={n <= r.rating ? "fill-current" : "text-rule-strong"} />
                      ))}
                    </div>
                    <span className="text-xs text-ink-faint">{fmtDay(r.createdAt)}</span>
                  </div>
                  {r.comment ? (
                    <p className="mt-3 whitespace-pre-wrap break-words text-[0.95rem] leading-relaxed text-ink">&ldquo;{r.comment}&rdquo;</p>
                  ) : (
                    <p className="mt-3 text-sm italic text-ink-faint">Rated without a comment</p>
                  )}
                  <div className="mt-4 flex items-center gap-2.5 border-t border-rule pt-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-sunk text-[0.68rem] font-semibold text-ink-soft ring-1 ring-inset ring-rule">
                      {initials(r.reviewer)}
                    </span>
                    <div className="min-w-0 text-sm">
                      <div className="font-semibold text-ink">
                        {r.reviewer}
                        {r.reviewerCountry && <span className="ml-1.5">{countryFlagEmoji(r.reviewerCountry)}</span>}
                        <span className="ml-1.5 text-xs font-normal text-ink-faint">Verified buyer</span>
                      </div>
                      {r.listingTitle && (
                        <div className="truncate text-xs text-ink-faint">
                          Bought{" "}
                          {r.listingSlug ? (
                            <Link href={`/listing/${r.listingSlug}`} className="font-medium text-brand-hover hover:underline">
                              {r.listingTitle}
                            </Link>
                          ) : (
                            r.listingTitle
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Listings for sale */}
        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-[-0.015em] text-ink">Listings for sale</h2>
            <span className="text-sm text-ink-faint">{seller.active.length} active</span>
          </div>
          {seller.active.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-rule-strong bg-paper-raised px-6 py-10 text-center text-sm text-ink-faint">
              Nothing for sale right now.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {seller.active.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          )}
        </section>

        {/* Sold */}
        {seller.sold.length > 0 && (
          <section className="mt-10">
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-[-0.015em] text-ink">Sold on Durqo</h2>
              <span className="text-sm text-ink-faint">{seller.sold.length} sold</span>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {seller.sold.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
