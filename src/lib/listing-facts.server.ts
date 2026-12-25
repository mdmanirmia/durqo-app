import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { incomeWindow } from "@/lib/income-averages";
import { MONETIZATION_MAP } from "@/lib/monetization-types";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 25, 2026: the numbers buyers care about, computed the same way the
// listing page does. Income lives in listing_monthly_stats (the old
// listings.monthly_income column is never written): average over the last
// 12 completed months, $0 for months without income. Profit subtracts the
// seller's monthly expenses. Traffic is the GA 12-month total / 12.
export interface ListingFacts {
  revenue: number | null; // null = no income reported
  profit: number | null;
  ageYears: number | null;
  monetization: string | null;
  traffic: { label: string; value: number } | null;
}

export async function loadListingFacts(
  admin: AdminClient,
  rows: { id: string; monthly_expenses?: unknown; business_age_years?: unknown; monetization_type_ids?: unknown }[]
): Promise<Map<string, ListingFacts>> {
  const ids = rows.map((r) => r.id);
  const out = new Map<string, ListingFacts>();
  if (!ids.length) return out;
  const [{ data: stats }, { data: seo }] = await Promise.all([
    admin.from("listing_monthly_stats").select("listing_id, month, income").in("listing_id", ids),
    admin.from("listing_seo_data").select("listing_id, ga_total_page_views, ga_total_users").in("listing_id", ids),
  ]);
  const seoById = new Map((seo ?? []).map((s) => [s.listing_id as string, s]));
  for (const r of rows) {
    const points = (stats ?? [])
      .filter((s) => s.listing_id === r.id)
      .map((s) => ({ month: String(s.month).slice(0, 7), income: s.income == null ? undefined : Number(s.income) }));
    const hasIncome = points.some((p) => typeof p.income === "number");
    const revenue = hasIncome ? incomeWindow(points, 12).average : null;
    const expenses = Array.isArray(r.monthly_expenses) ? (r.monthly_expenses as { amount?: unknown }[]) : [];
    const profit = revenue != null ? (expenses.length ? revenue - expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) : revenue) : null;
    const age = r.business_age_years != null && Number(r.business_age_years) > 0 ? Number(r.business_age_years) : null;
    const monet = Array.isArray(r.monetization_type_ids) ? (r.monetization_type_ids as string[]).map((m) => MONETIZATION_MAP[m] ?? m).filter(Boolean) : [];
    const s = seoById.get(r.id);
    const traffic =
      s?.ga_total_page_views != null && Number(s.ga_total_page_views) > 0
        ? { label: "Monthly views", value: Math.round(Number(s.ga_total_page_views) / 12) }
        : s?.ga_total_users != null && Number(s.ga_total_users) > 0
          ? { label: "Monthly visitors", value: Math.round(Number(s.ga_total_users) / 12) }
          : null;
    out.set(r.id, { revenue, profit, ageYears: age, monetization: monet.length ? monet.slice(0, 2).join(", ") : null, traffic });
  }
  return out;
}
