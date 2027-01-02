// Shared "Free Valuation" calculator (Sep 27, 2026 build, extended same day
// with a category-specific signal — see
// claude/free-valuation-lead-gen-addendum.md for the full brief).
//
// The core model is universal: an illustrative range built from a
// category-typical multiple of annual profit, nudged a little by business
// age. On top of that, each category asks for ONE extra metric that
// actually moves the needle for that kind of business — traffic for a
// content site, subscribers for a YouTube channel, downloads for an app —
// reusing the exact same Quick Stat keys/labels Durqo's real listing form
// already collects (src/lib/categories.ts), so the wording matches what a
// seller sees later when they actually list. This is still deliberately
// NOT a full per-category appraisal model (no attempt to reconcile all of a
// category's quick stats into one number) — just one well-chosen signal per
// category, applied as a modest multiplier on top of the profit/revenue
// math. Every place this number is shown says plainly that it's an
// estimate, not an appraisal or an offer.
import { CATEGORY_MAP, QUICK_STAT_LABELS, type QuickStatKey } from "@/lib/categories";

export interface ValuationMultiple {
  low: number;
  high: number;
}

// Annual-profit multiple ranges, grouped by how these categories typically
// trade for a small online-business sale: recurring-revenue software
// commands a premium over a content/social property whose realized profit
// is thinner and less durable. Ballpark, illustrative figures — not sourced
// from Durqo's own closed-sale data (too few completed sales yet to build a
// real comp model from), and intentionally conservative rather than
// optimistic, since overpromising a seller's price is worse for trust than
// underpromising it.
// 26 Dec 2026 (owner: "durqo te temon sale hoini. ... onno business theke
// valuation data niye durqo te banao", then "aro business er data dekhe
// nao"): until Durqo has enough sales of its own (Step 22,
// src/lib/sales-valuation.ts), ranges come from published sale data of
// other marketplaces and brokers, as multiples of yearly profit.
// low = the lowest published average for that kind of business,
// high = the best quarter / upper typical figure.
//   Flippa, Digital M&A Insights Report H1 2026 (sold deals Jan to Jun 2026),
//     average / top quarter: Content site 2.32 / 4.68, SaaS 2.47 / 4.06,
//     App 2.62 / 5.46, Media & community 1.63 / 3.89, YouTube 1.57 / 2.65,
//     Ecommerce 1.55 / 2.75, Service 1.43 / 2.31.
//   Empire Flippers: 2025 closed sales averaged 23.93x monthly (about 2.0x
//     yearly); content sites about 24x monthly in 2025 (2.0x); Amazon FBA
//     sales in 2025 averaged 2.1x.
//   Acquire.com Multiples Report 2025: SaaS median 3.9x net income
//     (3.7x under $100k); newsletters typically 2x to 4x.
//   Flippa newsletter guide: 30x to 45x monthly profit (2.5x to 3.75x).
//   FE International 2026: founder-run agencies 2x to 4x SDE, under
//     $500k EBITDA usually 2.5x to 3.5x on SDE.
// Categories with no published data keep Durqo's earlier typical range and
// say so.
// 1 Jan 2027 (owner: the years must follow the data). The years shown on
// the valuation page come from here, so they change whenever the market
// figures above are refreshed (a yearly scheduled task does that each
// January). Durqo's own sales are always the last 24 months, counted live.
export const MARKET_DATA_YEARS = { from: 2025, to: 2026 };
export const MARKET_DATA_PERIOD = `${MARKET_DATA_YEARS.from} to ${MARKET_DATA_YEARS.to}`;
export const MARKET_SOURCES_SHORT = `Flippa, Empire Flippers, Acquire.com and FE International sale data, ${MARKET_DATA_PERIOD}`;
// 1 Jan 2027: sanity limits for the free valuation form (and its server action).
export const VALUATION_MAX_MONTHLY_USD = 5_000_000;
const NO_MARKET_DATA = "Durqo's typical range (no public sale data for this category)";
const FLIPPA = "Flippa sold deals Jan to Jun 2026";
const EF = "Empire Flippers 2025 sales";
const ACQ = "Acquire.com 2025";

export const CATEGORY_MULTIPLES: Record<string, ValuationMultiple & { source: string }> = {
  websites: { low: 2.0, high: 4.68, source: `content sites: ${EF} (about 2.0x) and ${FLIPPA} (2.32x average, 4.68x best quarter)` },
  "e-commerce": { low: 1.55, high: 2.75, source: `ecommerce: ${FLIPPA} (1.55x average, 2.75x best quarter); ${EF} averaged about 2.0x` },
  "youtube-channels": { low: 1.57, high: 2.65, source: `YouTube channels: ${FLIPPA} (1.57x average, 2.65x best quarter)` },
  "social-media-accounts": { low: 1.63, high: 3.89, source: `media and community businesses: ${FLIPPA} (1.63x average, 3.89x best quarter)` },
  saas: { low: 2.47, high: 4.06, source: `SaaS: ${FLIPPA} (2.47x average, 4.06x best quarter); ${ACQ} median 3.9x` },
  "ai-apps-tools": { low: 2.47, high: 4.06, source: `SaaS: ${FLIPPA} (2.47x average, 4.06x best quarter); ${ACQ} median 3.9x` },
  "apps-tools": { low: 2.62, high: 5.46, source: `apps: ${FLIPPA} (2.62x average, 5.46x best quarter)` },
  "startup-business": { low: 2.47, high: 4.06, source: `SaaS: ${FLIPPA} (2.47x average, 4.06x best quarter); ${ACQ} median 3.9x` },
  "plugins-themes-extensions": { low: 2.47, high: 4.06, source: `software: ${FLIPPA} SaaS (2.47x average, 4.06x best quarter)` },
  // Domains don't trade on a profit multiple at all — handled by the
  // revenue/floor fallback below.
  domains: { low: 0, high: 0, source: NO_MARKET_DATA },
  "amazon-stores-kdp": { low: 2.1, high: 2.75, source: `Amazon FBA: ${EF} (2.1x average); ecommerce best quarter on Flippa, Jan to Jun 2026 (2.75x)` },
  "service-business": { low: 1.43, high: 2.31, source: `service businesses: ${FLIPPA} (1.43x average, 2.31x best quarter)` },
  "digital-agencies": { low: 1.43, high: 3.5, source: `agencies: ${FLIPPA} service average 1.43x; FE International 2026, small founder-run agencies 2.5x to 3.5x` },
  games: { low: 2.62, high: 5.46, source: `apps: ${FLIPPA} (2.62x average, 5.46x best quarter)` },
  newsletters: { low: 2.0, high: 3.75, source: `newsletters: ${ACQ} (2x to 4x) and Flippa's newsletter guide (2.5x to 3.75x)` },
  "crypto-blockchain": { low: 2, high: 4, source: NO_MARKET_DATA },
};

const DEFAULT_MULTIPLE: ValuationMultiple & { source: string } = { low: 2, high: 3.5, source: NO_MARKET_DATA };

// ---- Category-specific secondary signal --------------------------------
// One extra metric per category (where one clearly applies), each with its
// own low/mid/high tiers and a small factor per tier — the same modest
// +/-10-15% range the age adjustment uses, since this is a supporting
// signal on top of the real revenue/profit math, not a second core input.
// Categories with no natural extra signal here (e.g. Amazon Stores & KDP)
// simply aren't listed — the form skips the extra field for them and the
// combined factor falls back to 1.0 for that part.
export interface CategoryMetricConfig {
  key: QuickStatKey;
  label: string;
  placeholder: string;
  helpText: string;
  tiers: { max: number; factor: number }[]; // ascending, last entry should use Infinity
  // Shown next to the label (e.g. "Monthly Visitors (Google Analytics)") for
  // a metric a seller would actually go look up in a specific tool rather
  // than just know off the top of their head — owner's request, Sep 27,
  // 2026. Omitted for metrics sellers already track directly (subscriber
  // counts, active clients, app store stats, etc.).
  sourceHint?: string;
}

function tiers(...entries: [number, number][]): { max: number; factor: number }[] {
  return entries.map(([max, factor]) => ({ max, factor }));
}

export const CATEGORY_METRICS: Partial<Record<string, CategoryMetricConfig>> = {
  websites: {
    key: "monthly_visitors",
    label: QUICK_STAT_LABELS.monthly_visitors,
    placeholder: "e.g. 25000",
    helpText: "More consistent traffic supports a higher multiple.",
    tiers: tiers([5000, 0.95], [50000, 1.0], [Infinity, 1.1]),
    sourceHint: "Google Analytics",
  },
  "e-commerce": {
    key: "monthly_visitors",
    label: QUICK_STAT_LABELS.monthly_visitors,
    placeholder: "e.g. 25000",
    helpText: "More consistent traffic supports a higher multiple.",
    tiers: tiers([5000, 0.95], [50000, 1.0], [Infinity, 1.1]),
    sourceHint: "Google Analytics",
  },
  "youtube-channels": {
    key: "subscribers",
    label: QUICK_STAT_LABELS.subscribers,
    placeholder: "e.g. 50000",
    helpText: "A larger subscriber base supports a higher multiple.",
    tiers: tiers([10000, 0.95], [100000, 1.0], [Infinity, 1.1]),
  },
  "social-media-accounts": {
    key: "followers",
    label: QUICK_STAT_LABELS.followers,
    placeholder: "e.g. 50000",
    helpText: "A larger, engaged following supports a higher multiple.",
    tiers: tiers([10000, 0.95], [100000, 1.0], [Infinity, 1.1]),
  },
  saas: {
    key: "active_subscribers",
    label: QUICK_STAT_LABELS.active_subscribers,
    placeholder: "e.g. 300",
    helpText: "More active subscribers means more proven recurring revenue.",
    tiers: tiers([100, 0.95], [1000, 1.0], [Infinity, 1.1]),
  },
  "ai-apps-tools": {
    key: "active_subscribers",
    label: QUICK_STAT_LABELS.active_subscribers,
    placeholder: "e.g. 300",
    helpText: "More active subscribers means more proven recurring revenue.",
    tiers: tiers([100, 0.95], [1000, 1.0], [Infinity, 1.1]),
  },
  "apps-tools": {
    key: "total_downloads",
    label: QUICK_STAT_LABELS.total_downloads,
    placeholder: "e.g. 100000",
    helpText: "More installs signals a larger, more defensible user base.",
    tiers: tiers([10000, 0.95], [100000, 1.0], [Infinity, 1.08]),
  },
  "plugins-themes-extensions": {
    key: "total_downloads",
    label: QUICK_STAT_LABELS.total_downloads,
    placeholder: "e.g. 100000",
    helpText: "More installs signals a larger, more defensible user base.",
    tiers: tiers([10000, 0.95], [100000, 1.0], [Infinity, 1.08]),
  },
  games: {
    key: "total_downloads",
    label: QUICK_STAT_LABELS.total_downloads,
    placeholder: "e.g. 100000",
    helpText: "More installs signals a larger, more defensible player base.",
    tiers: tiers([10000, 0.95], [100000, 1.0], [Infinity, 1.08]),
  },
  domains: {
    key: "domain_age",
    label: "Domain Age (years)",
    placeholder: "e.g. 5",
    helpText: "Older, aged domains typically carry more value on their own.",
    tiers: tiers([1, 0.9], [5, 1.0], [Infinity, 1.15]),
  },
  "service-business": {
    key: "active_clients",
    label: QUICK_STAT_LABELS.active_clients,
    placeholder: "e.g. 15",
    helpText: "More active clients means more diversified, durable revenue.",
    tiers: tiers([5, 0.95], [20, 1.0], [Infinity, 1.08]),
  },
  "digital-agencies": {
    key: "active_clients",
    label: QUICK_STAT_LABELS.active_clients,
    placeholder: "e.g. 15",
    helpText: "More active clients means more diversified, durable revenue.",
    tiers: tiers([5, 0.95], [20, 1.0], [Infinity, 1.08]),
  },
  newsletters: {
    key: "subscribers",
    label: QUICK_STAT_LABELS.subscribers,
    placeholder: "e.g. 5000",
    helpText: "A larger subscriber list supports a higher multiple.",
    tiers: tiers([1000, 0.95], [10000, 1.0], [Infinity, 1.08]),
  },
  "crypto-blockchain": {
    key: "monthly_visitors",
    label: QUICK_STAT_LABELS.monthly_visitors,
    placeholder: "e.g. 25000",
    helpText: "More consistent traffic supports a higher multiple.",
    tiers: tiers([5000, 0.95], [50000, 1.0], [Infinity, 1.08]),
    sourceHint: "Google Analytics",
  },
  "startup-business": {
    key: "funding_raised",
    label: QUICK_STAT_LABELS.funding_raised,
    placeholder: "e.g. 50000 (0 if none)",
    helpText: "Prior funding is a signal of outside validation, not a guarantee of a higher price.",
    tiers: tiers([0, 1.0], [Infinity, 1.05]),
  },
};

function categoryMetricFactor(categoryId: string, value: number | undefined): number {
  const config = CATEGORY_METRICS[categoryId];
  if (!config || value === undefined || value === null || Number.isNaN(value)) return 1.0;
  const clamped = Math.max(0, value);
  const tier = config.tiers.find((t) => clamped <= t.max);
  return tier?.factor ?? 1.0;
}

export function getCategoryMetricConfig(categoryId: string): CategoryMetricConfig | null {
  return CATEGORY_METRICS[categoryId] ?? null;
}

// A conservative revenue-based fallback for a break-even or pre-profit
// business (annual profit <= 0, but there's still real revenue to point
// to), and an absolute floor shown when there's no financial signal at all
// (e.g. a domain, or a brand-new listing with $0 everywhere) — small
// numbers on purpose, so the tool never reads as promising a price for an
// asset it has nothing to base one on.
const REVENUE_FALLBACK_MULTIPLE: ValuationMultiple = { low: 1, high: 2 };
const NO_SIGNAL_FLOOR: ValuationMultiple = { low: 500, high: 5000 };

export interface ValuationInput {
  categoryId: string;
  monthlyRevenue: number;
  monthlyProfit: number;
  businessAgeYears: number;
  // The one category-specific Quick Stat collected on the form (see
  // CATEGORY_METRICS above) — undefined for a category with no configured
  // metric, or if the seller left it blank.
  categoryMetricValue?: number;
}

// Step 22: "durqo_sales" when the range comes from real Durqo sales.
export type ValuationBasis = "profit" | "revenue" | "floor" | "durqo_sales";

export interface ValuationResult {
  low: number;
  high: number;
  basis: ValuationBasis;
  // Step 22: only for basis "durqo_sales".
  salesCount?: number;
  multipleLow?: number;
  multipleHigh?: number;
  measure?: "profit" | "revenue";
  // Where the multiple comes from (basis "profit").
  source?: string;
}

// A business under a year old hasn't yet proven its numbers hold up over
// time; one running 3+ years has — a modest +/-10% swing applied to the
// multiple only, never to the revenue/profit figures the seller entered.
function ageFactor(years: number): number {
  if (years < 1) return 0.9;
  if (years >= 3) return 1.1;
  return 1.0;
}

function roundToHundred(n: number): number {
  return Math.round(n / 100) * 100;
}

export function estimateValuation(input: ValuationInput): ValuationResult {
  const annualRevenue = Math.max(0, input.monthlyRevenue) * 12;
  const annualProfit = Math.max(0, input.monthlyProfit) * 12;
  const multiple = CATEGORY_MULTIPLES[input.categoryId] ?? DEFAULT_MULTIPLE;

  // Age and the category-specific signal are two independent, modest
  // adjustments on the same multiple — combined and then clamped to a
  // +/-25% band overall, so two "high" signals together (e.g. a mature
  // business with a large audience) can't compound into an implausible
  // swing the way multiplying two +10-15% factors uncapped could.
  const combinedFactor = Math.min(
    1.25,
    Math.max(0.75, ageFactor(Math.max(0, input.businessAgeYears)) * categoryMetricFactor(input.categoryId, input.categoryMetricValue))
  );

  if (annualProfit > 0 && multiple.high > 0) {
    return {
      low: roundToHundred(annualProfit * multiple.low * combinedFactor),
      high: roundToHundred(annualProfit * multiple.high * combinedFactor),
      basis: "profit",
      source: multiple.source,
    };
  }

  if (annualRevenue > 0) {
    return {
      low: roundToHundred(annualRevenue * REVENUE_FALLBACK_MULTIPLE.low * combinedFactor),
      high: roundToHundred(annualRevenue * REVENUE_FALLBACK_MULTIPLE.high * combinedFactor),
      basis: "revenue",
    };
  }

  return {
    low: roundToHundred(NO_SIGNAL_FLOOR.low * combinedFactor),
    high: roundToHundred(NO_SIGNAL_FLOOR.high * combinedFactor),
    basis: "floor",
  };
}

export function valuationCategoryOptions(): { id: string; name: string }[] {
  return Object.values(CATEGORY_MAP).map((c) => ({ id: c.id, name: c.name }));
}

// Business-age buckets shown on the form — plain years under the hood so
// estimateValuation() above stays a single numeric input, but a seller
// thinks in "under a year" / "3+ years", not a slider.
export const BUSINESS_AGE_OPTIONS: { value: number; label: string }[] = [
  { value: 0.25, label: "Under 6 months" },
  { value: 0.75, label: "6–12 months" },
  { value: 2, label: "1–3 years" },
  { value: 4, label: "3+ years" },
];
