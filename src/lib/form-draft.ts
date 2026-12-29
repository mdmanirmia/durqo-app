import { QUICK_STAT_COLUMNS } from "@/lib/data/map-listing";

// 28 Dec 2026: shared by the Add New Business form and its server actions
// (form-draft-actions.ts). The columns Create Business may write into a
// form draft: exactly the ones the form's own insert sets, never status,
// verification, payment or seller fields.
export const FORM_DRAFT_COLUMNS = new Set<string>([
  "category_id",
  "title",
  "business_url",
  "location",
  "price",
  "discounted_price",
  "overview",
  "monthly_expenses",
  "monetization_type_ids",
  "sale_includes_assets",
  "sale_includes_support",
  "featured_requested",
  "ga_access_confirmed",
  "gsc_access_confirmed",
  "business_platform",
  "loom_video_url",
  "niches",
  ...Object.values(QUICK_STAT_COLUMNS),
]);

/** Placeholder slug a form draft gets until Create Business. */
export function isFormDraftSlug(slug: string): boolean {
  return /^draft-[0-9a-f]{8}-[0-9a-f]{4}-/.test(slug);
}

/** 86 -> "1m 26s", the way the form's Avg. Engagement Time field is typed. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${s % 60}s` : `${s}s`;
}
