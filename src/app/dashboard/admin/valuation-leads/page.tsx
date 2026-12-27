import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORY_MAP } from "@/lib/categories";
import AdminValuationLeadsTable, { type AdminValuationLeadRow } from "./AdminValuationLeadsTable";
import SalesDataPanel, { type SaleRow } from "@/components/admin/SalesDataPanel";
import { MIN_SALES, categoryReadiness } from "@/lib/sales-valuation";
import { loadSaleRecords } from "@/lib/sales-valuation.server";

function requestNow() {
  return Date.now();
}

// Sep 27, 2026 Free Valuation lead-gen build — every /valuation submission
// (src/app/valuation/actions.ts) lands in valuation_leads; this is where
// the Durqo team triages them as sales leads. Same status-filter-via-
// searchParams pattern as /dashboard/admin/withdrawals.
export default async function AdminValuationLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const { status } = await searchParams;
  const admin = createAdminClient();

  let rows: AdminValuationLeadRow[] = [];
  if (admin) {
    let query = admin.from("valuation_leads").select("*").order("created_at", { ascending: false });
    if (status) query = query.eq("status", status);
    const { data: leads } = await query;

    rows = (leads ?? []).map((l) => ({
      id: l.id,
      name: l.name,
      email: l.email,
      phone: l.phone ?? null,
      categoryId: l.category_id,
      categoryName: CATEGORY_MAP[l.category_id]?.name ?? l.category_id,
      monthlyRevenue: Number(l.monthly_revenue),
      monthlyProfit: Number(l.monthly_profit),
      businessAgeYears: Number(l.business_age_years),
      // Sep 27, 2026 same-day follow-up: the one category-specific Quick
      // Stat the form asks for (see src/lib/valuation.ts's
      // CATEGORY_METRICS) — null for a submission from before this column
      // existed, or a category with no configured metric.
      categoryMetricValue: l.category_metric_value !== null && l.category_metric_value !== undefined ? Number(l.category_metric_value) : null,
      estimatedLow: Number(l.estimated_low),
      estimatedHigh: Number(l.estimated_high),
      status: l.status,
      adminNote: l.admin_note ?? null,
      createdAt: (l.created_at as string).slice(0, 10),
    }));
  }

  const newCount = rows.filter((r) => r.status === "new").length;

  // Step 22 (Dec 26, 2026): the real sales behind valuations.
  let saleRows: SaleRow[] = [];
  let ready: { category: string; sales: number; on: boolean }[] = [];
  if (admin) {
    const { data: sr } = await admin.from("sale_records").select("*").order("completed_at", { ascending: false }).limit(100);
    saleRows = (sr ?? []).map((r) => ({
      orderId: r.order_id as string,
      category: CATEGORY_MAP[r.category_id as string]?.name ?? (r.category_id as string),
      price: Number(r.price_usd),
      profit: r.monthly_profit == null ? null : Number(r.monthly_profit),
      revenue: r.monthly_revenue == null ? null : Number(r.monthly_revenue),
      completedAt: r.completed_at as string,
      excluded: !!r.excluded,
      reason: (r.excluded_reason as string) ?? null,
      filled: !!r.facts_filled_at,
    }));
    ready = [...categoryReadiness(await loadSaleRecords(admin), requestNow()).entries()].map(([id, v]) => ({ category: CATEGORY_MAP[id]?.name ?? id, ...v }));
  }

  return (
    // 2026-10-02 design fix ("valuation lead er onektai kete geche" - most
    // of the table was getting cut off): this table's 8 columns need
    // min-w-[1040px] (AdminValuationLeadsTable.tsx) to stay readable, which
    // didn't fit the default 1280px-capped Container once the 220px admin
    // sidebar and gaps were subtracted - the same cut-off bug the Users
    // table hit on 2026-09-20 (admin-users-table-width-fix-addendum.md),
    // fixed there the same way: `wide` raises the Container's cap to
    // 1600px, which is plenty of room either way, even without scrolling.
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard" wide>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl">Valuation Leads{status ? ` - ${status}` : ""}</h2>
        {!admin && <span className="text-sm text-danger">Admin data source unavailable.</span>}
      </div>
      {!status && newCount > 0 && (
        <p className="mb-4 text-sm text-ink-soft">{newCount} new lead{newCount === 1 ? "" : "s"} waiting for follow-up.</p>
      )}
      <SalesDataPanel rows={saleRows} ready={ready} minSales={MIN_SALES} />
      <AdminValuationLeadsTable rows={rows} />
    </DashboardShell>
  );
}
