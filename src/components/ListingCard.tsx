import { SALE_OUTCOME_LABEL, showsSoldSeal } from "@/lib/sale-outcome";
import Link from "next/link";
import { BadgeCheck, MapPin, Globe, ArrowUpRight, CalendarClock, Sparkles, TrendingUp } from "lucide-react";
import { Listing } from "@/lib/types";
import { CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { stripOverviewMarkup } from "@/lib/overview-format";
import { MONETIZATION_MAP } from "@/lib/monetization-types";
import { fmtUSD, fmtUSDOrNA, fmtAgeOrNA } from "@/lib/format";
import WishlistButton from "./WishlistButton";
import SoldSeal from "./listings/SoldSeal";
import { CATEGORY_ACCENTS } from "@/lib/category-accents";

// The one card used everywhere a listing is shown — homepage, /buy grid,
// dashboards. /buy's Table view is a different component (ListingsTable).
//
// Card-data honesty rules (buy-page redesign, Section 9): every field shows
// real data only. Revenue/Profit/Age show "N/A" when nobody recorded a
// value and "$0"/"New" only when that's the actual stored value — missing
// is never silently treated as zero (a change from this card's earlier
// always-"$0"-for-missing-income behavior).

// Dec 21, 2026: `featured` shows the gold Featured badge for a listing
// whose paid Featured week is running (src/lib/featured.ts).
export default function ListingCard({ listing, featured }: { listing: Listing; featured?: boolean }) {
  const category = CATEGORY_MAP[listing.categoryId];
  // Compact category metadata only (Section 9) — a small line icon, not a
  // visual anchor, so it can never grow the card.
  const Icon = CATEGORY_ICONS[listing.categoryId] ?? Globe;

  const revenue = listing.quickStats.monthly_income as number | undefined;
  const expenseTotal = listing.monthlyExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const profit = revenue !== undefined ? (listing.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue) : undefined;
  // Sep 8 2026 ("jei sob listing er location thakbena, oi sob listing er
  // card e location Remote deya thakbe" — a listing with no location set
  // should show "Remote" on its card instead of leaving the spot blank):
  // `||` (not `??`) so an empty-string value falls back too, same as the
  // truthiness check this used to gate on below.
  const location = (listing.quickStats.location as string | undefined) || listing.location || "Remote";

  const allTags = (listing.monetizationTypeIds ?? []).map((id) => MONETIZATION_MAP[id]).filter(Boolean);
  const tags = allTags.slice(0, 2);
  const extraTagCount = allTags.length - tags.length;

  const hasDiscount = listing.discountedPrice != null && listing.discountedPrice < listing.price;
  // Real, computed percentage off the original asking price (never rounded
  // up into a bigger claim than the actual discount).
  const discountPct = hasDiscount ? Math.floor((1 - (listing.discountedPrice as number) / listing.price) * 100) : 0;
  const isSold = listing.status === "sold";
  const showFeatured = !!featured && !isSold;
  const href = `/listing/${listing.slug}`;
  const accent = CATEGORY_ACCENTS[listing.categoryId] ?? "#10B981";

  const askPrice = listing.discountedPrice ?? listing.price;

  // Oct 22, 2026 ("card er dekhte aro sundor kore and premium koro", then
  // "aro premium and professional koro"): premium redesign. Same data and
  // honesty rules as before. Each category gets a quiet accent color (thin
  // top rule, soft header tint, icon); everything else stays neutral so the
  // card reads as professional rather than colorful. Whole card is
  // clickable via the stretched title link; wishlist stays its own button.
  // Dec 8, 2026 (homepage v2 polish): neutral grey outline at rest (the
  // category colour now only shows in the thin top rule, a fainter header
  // tint and the icon); the coloured outline still appears on hover.
  const card = (
    <div
      style={{ "--acc": accent } as React.CSSProperties}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.04),0_4px_16px_-12px_rgba(11,19,36,0.14)] transition duration-300 ${showFeatured ? "border-[1.5px] border-amber-500 hover:border-amber-500" : "border-[#E4E7EC] hover:-translate-y-1 hover:border-[#CBD2DC]"} hover:shadow-[0_1px_2px_rgba(11,19,36,0.04),0_28px_56px_-30px_rgba(11,19,36,0.35)]`}
    >
      {/* Dec 23, 2026 ("listing gulo dekhanor background color… aro premium and
          professional"): the rainbow of category top rules and tinted headers
          is gone. Cards are neutral white; the category colour now lives only
          in a small tinted icon chip. Featured keeps its gold rule. */}
      {showFeatured && <span className="h-[3px] w-full bg-amber-500" aria-hidden />}

      {/* Dec 23, 2026: sold cards carry a stamped "SOLD" seal instead of the small pill. */}
      {isSold && showsSoldSeal(listing.saleOutcome) && (
        <span className="pointer-events-none absolute right-4 top-[122px] z-[5] rotate-[-12deg] drop-shadow-[0_6px_14px_rgba(4,120,87,0.18)]">
          <SoldSeal size={112} />
        </span>
      )}
      {/* 26 Dec 2026 (Master Blueprint, three Sold statuses): only a genuine
          Durqo sale gets the seal; the other two get a plain label. */}
      {isSold && !showsSoldSeal(listing.saleOutcome) && (
        <div className="border-b border-[#E4E7EC] bg-[#F2F4F7] py-1.5 text-center text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#475467]">
          {SALE_OUTCOME_LABEL[listing.saleOutcome ?? "no_longer_available"]}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition-transform duration-300 group-hover:scale-105"
            style={{ color: accent, backgroundColor: "color-mix(in srgb, var(--acc) 9%, #fff)" }}
          >
            <Icon size={18} aria-hidden />
          </span>
          <span className="truncate text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-ink-faint">
            {category?.name ?? listing.categoryId}
          </span>
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <span className="rounded-full">
            <WishlistButton listingId={listing.id} size="lg" />
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-3">
        <h4 className="flex min-w-0 items-center gap-1.5 text-[1.08rem] font-semibold leading-snug tracking-tight text-ink">
          <Link href={href} className="truncate after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {listing.title}
          </Link>
          {listing.isVerified && (
            // Sits above the card's stretched link so hovering the tick shows
            // its own "Verified listing" tooltip.
            <span className="group/tick relative z-10 inline-flex shrink-0" role="img" aria-label="Verified listing">
              <BadgeCheck size={19} fill="#10B981" className="text-white" aria-hidden />
              <span
                className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md bg-brand-strong px-2 py-1 text-[0.68rem] font-semibold tracking-normal text-white opacity-0 shadow-lg transition duration-150 group-hover/tick:translate-y-0 group-hover/tick:opacity-100"
                aria-hidden
              >
                Verified listing
                <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-brand-strong" />
              </span>
            </span>
          )}
        </h4>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{listing.overview ? stripOverviewMarkup(listing.overview) : "Not disclosed"}</p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-faint">
            {/* Step 4 (Dec 26 2026): earning businesses carry a clear label. */}
            {listing.earning === "earning" && !isSold && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[0.66rem] font-bold uppercase tracking-[0.06em] text-[#047857] ring-1 ring-[#A7F3D0]">
                <TrendingUp size={11} aria-hidden /> Earning
              </span>
            )}
            <span className="flex items-center gap-1">
              <MapPin size={12} /> {location}
            </span>
            {listing.businessAgeYears != null && (
              <span className="flex items-center gap-1">
                <CalendarClock size={12} /> {fmtAgeOrNA(listing.businessAgeYears)}
              </span>
            )}
          </div>
        </div>

        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span key={t} className="rounded-md bg-paper-sunk px-2 py-1 text-[0.68rem] font-medium text-ink-soft">
                {t}
              </span>
            ))}
            {extraTagCount > 0 && (
              <span className="rounded-md bg-paper-sunk px-2 py-1 text-[0.68rem] font-medium text-ink-faint">+{extraTagCount}</span>
            )}
          </div>
        )}

        <div className="mt-auto pt-4">
          {/* Dec 23, 2026 (homepage comparison): "$0 / $0" boxes read as a
              dead business; a listing with no income yet now says so plainly. */}
          {/* Dec 23 follow-up ("income data and khoroch er data nah dei tahole
              seita o pre revenue"): no income and no expenses recorded is shown
              as Pre-revenue too, worded as "not reported" since nobody said $0. */}
          {/* Dec 23, 2026 ("kisu pre revenue dekhai and kisu N/A dekhai"): any
              listing without income data is Pre-revenue, even if the seller
              entered expenses, instead of "N/A / N/A". */}
          {revenue === undefined || revenue === 0 ? (
            <dl className="rounded-xl bg-[#F6F7F9] px-4 py-2.5">
              <dt className="text-[0.6rem] font-semibold uppercase tracking-[0.06em] text-ink-faint">Revenue/mo</dt>
              <dd className="mt-0.5 truncate text-[0.95rem] font-semibold text-ink">
                {listing.earning === "not_disclosed" ? (
                  "Not disclosed"
                ) : listing.earning === "earning" ? (
                  <>
                    Earning <span className="text-xs font-medium text-ink-faint">· ask the seller for figures</span>
                  </>
                ) : (
                  <>
                    Pre-revenue{" "}
                    <span className="text-xs font-medium text-ink-faint">· {revenue === 0 ? "no revenue yet" : "no revenue reported"}</span>
                  </>
                )}
              </dd>
            </dl>
          ) : (
          <dl className="grid grid-cols-2 divide-x divide-[#E4E7EC] rounded-xl bg-[#F6F7F9]">
            {[
              { label: "Revenue/mo", value: fmtUSDOrNA(revenue), missing: revenue === undefined, good: false, bad: false },
              {
                label: profit !== undefined && profit < 0 ? "Loss/mo" : "Profit/mo",
                // Dec 23, 2026: costs above income showed as "$-50"; now "-$50" in red.
                value: profit !== undefined && profit < 0 ? `-${fmtUSD(-profit)}` : fmtUSDOrNA(profit),
                missing: profit === undefined,
                good: profit !== undefined && profit > 0,
                bad: profit !== undefined && profit < 0,
              },
            ].map(({ label, value, missing, good, bad }) => (
              <div key={label} className="min-w-0 px-4 py-2.5">
                <dt className="whitespace-nowrap text-[0.6rem] font-semibold uppercase tracking-[0.06em] text-ink-faint">{label}</dt>
                <dd className={`mono mt-0.5 truncate text-[0.95rem] font-semibold ${missing ? "text-ink-faint" : good ? "text-brand-hover" : bad ? "text-[#B91C1C]" : "text-ink"}`}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-[#EEF0F3] px-5 py-4">
        <div className="min-w-0">
          <span className="block text-[0.58rem] font-semibold uppercase tracking-[0.08em] text-ink-faint">Asking price</span>
          <div className="mono flex flex-wrap items-baseline gap-x-2">
            <span className="text-[1.3rem] font-bold tracking-tight text-ink">{fmtUSD(askPrice)}</span>
            {hasDiscount && (
              <>
                <span className="text-xs text-ink-faint line-through">{fmtUSD(listing.price)}</span>
                {discountPct > 0 && (
                  <span className="rounded-md bg-[#FEF2F2] px-1.5 py-0.5 text-[0.62rem] font-bold text-[#B91C1C]">-{discountPct}%</span>
                )}
              </>
            )}
          </div>
        </div>
        <span
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-strong px-4 py-2.5 text-sm font-semibold text-white transition-all duration-300 group-hover:gap-2 group-hover:bg-brand"
          aria-hidden
        >
          View Listing
          <ArrowUpRight size={15} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </div>
  );

  if (!showFeatured) return card;

  // Dec 21, 2026 (owner picked design "D"): a navy "Featured" label floating
  // on the card's gold border. It sits in a wrapper above the card because
  // the card clips its own content (overflow-hidden); the wrapper also
  // carries the hover lift so the label moves with the card.
  return (
    <div className="relative h-full pt-3 transition duration-300 hover:-translate-y-1">
      <span className="pointer-events-none absolute left-5 top-0 z-20 inline-flex items-center gap-1.5 rounded-full bg-brand-strong px-3 py-1.5 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-amber-300 shadow-[0_6px_14px_-6px_rgba(11,19,36,0.6)]">
        <Sparkles size={11} aria-hidden /> Featured
      </span>
      {card}
    </div>
  );
}