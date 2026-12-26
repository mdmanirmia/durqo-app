import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { comparePeriods, type HealthData, type HealthEvent, type PeriodKey, type SaleRow } from "@/lib/admin-health";
import { earningStatus } from "@/lib/earning-status";
import { incomeWindow } from "@/lib/income-averages";
import { computeSuccessFee } from "@/lib/fees";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;


// Step 11 (26 Dec 2026): everything the admin "Health of Durqo" card and the
// weekly summary email show, read fresh from the database.
export async function loadHealth(admin: AdminClient, now: number): Promise<HealthData> {
  const [{ data: events }, { data: live }, { count: soldOnDurqo }, { data: done }] = await Promise.all([
    admin
      .from("durqo_events")
      .select("event, actor_id, occurred_at")
      .in("event", ["buyer_contacted_seller", "order_created", "offer_made", "offer_accepted", "listing_submitted", "account_created", "valuation_requested"])
      .range(0, 99999),
    admin.from("listings").select("id, is_verified, revenue_status").eq("status", "published"),
    admin.from("listings").select("id", { count: "exact", head: true }).eq("sale_outcome", "sold_on_durqo"),
    admin
      .from("orders")
      .select("id, amount, completed_at, buyer_id, seller_id, processor_fee, processor_fee_currency, listings(title)")
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(50),
  ]);

  const ev = (events ?? []) as HealthEvent[];
  const periods = Object.fromEntries((["7d", "30d", "all"] as PeriodKey[]).map((k) => [k, comparePeriods(ev, k, now)])) as HealthData["periods"];

  const liveRows = live ?? [];
  const ids = liveRows.map((l) => l.id as string);
  const { data: stats } = ids.length
    ? await admin.from("listing_monthly_stats").select("listing_id, month, income").in("listing_id", ids)
    : { data: [] };
  const pts = new Map<string, { month: string; income: number }[]>();
  for (const r of stats ?? []) {
    if (typeof r.income !== "number") continue;
    const a = pts.get(r.listing_id as string) ?? [];
    a.push({ month: String(r.month).slice(0, 7), income: r.income });
    pts.set(r.listing_id as string, a);
  }
  const earningListings = liveRows.filter((l) => {
    const p = pts.get(l.id as string);
    return earningStatus(l.revenue_status ?? null, p?.length ? incomeWindow(p, 12).average : undefined) === "earning";
  }).length;

  const sales: SaleRow[] = (done ?? [])
    .filter((o) => o.buyer_id !== o.seller_id)
    .map((o) => {
      const l = (Array.isArray(o.listings) ? o.listings[0] : o.listings) as { title?: string } | null;
      const price = Number(o.amount ?? 0);
      return {
        orderId: o.id as string,
        title: l?.title ?? "Listing",
        completedAt: (o.completed_at as string) ?? null,
        price,
        durqoFee: computeSuccessFee(price).feeCents / 100,
        paymentFee: o.processor_fee == null ? null : Number(o.processor_fee),
        paymentFeeCurrency: (o.processor_fee_currency as string) ?? null,
      };
    });

  return {
    periods,
    liveListings: liveRows.length,
    verifiedListings: liveRows.filter((l) => l.is_verified).length,
    earningListings,
    salesOnDurqo: soldOnDurqo ?? 0,
    sales,
  };
}
