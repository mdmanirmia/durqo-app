import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { loadListingFacts } from "@/lib/listing-facts.server";
import { salesValuation, type SaleRecord, type SalesValuation } from "@/lib/sales-valuation";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 22 (Dec 26, 2026).
export async function loadSaleRecords(admin: AdminClient, categoryId?: string): Promise<SaleRecord[]> {
  let q = admin.from("sale_records").select("category_id, price_usd, monthly_revenue, monthly_profit, completed_at, excluded, facts_filled_at");
  if (categoryId) q = q.eq("category_id", categoryId);
  const { data } = await q;
  return (data ?? []).map((r) => ({
    category_id: r.category_id as string,
    price_usd: Number(r.price_usd),
    monthly_revenue: r.monthly_revenue == null ? null : Number(r.monthly_revenue),
    monthly_profit: r.monthly_profit == null ? null : Number(r.monthly_profit),
    completed_at: r.completed_at as string,
    excluded: !!r.excluded,
    facts_filled_at: (r.facts_filled_at as string) ?? null,
  }));
}

export async function valuationFromSales(
  admin: AdminClient | null,
  input: { categoryId: string; monthlyProfit: number; monthlyRevenue: number }
): Promise<SalesValuation | null> {
  if (!admin) return null;
  return salesValuation(await loadSaleRecords(admin, input.categoryId), input, Date.now());
}

// Fill each new sale's income at the time of sale: the same 12-month
// average revenue (minus listed costs for profit) the listing page shows.
export async function fillSaleFacts(admin: AdminClient) {
  const { data: pending } = await admin.from("sale_records").select("order_id, listing_id").is("facts_filled_at", null).limit(50);
  if (!pending?.length) return { filled: 0 };
  const ids = pending.map((p) => p.listing_id as string).filter(Boolean);
  const { data: listings } = ids.length
    ? await admin.from("listings").select("id, monthly_expenses, business_age_years").in("id", ids)
    : { data: [] };
  const facts = await loadListingFacts(admin, (listings ?? []) as { id: string }[]);
  let filled = 0;
  for (const p of pending) {
    const f = p.listing_id ? facts.get(p.listing_id as string) : undefined;
    const { error } = await admin
      .from("sale_records")
      .update({
        monthly_revenue: f?.revenue ?? null,
        monthly_profit: f?.profit ?? null,
        age_years: f?.ageYears ?? null,
        facts_filled_at: new Date().toISOString(),
      })
      .eq("order_id", p.order_id);
    if (!error) filled++;
  }
  return { filled };
}
