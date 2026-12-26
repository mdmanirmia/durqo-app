import type { SupabaseClient } from "@supabase/supabase-js";

// Master Blueprint rule (26 Dec 2026): only genuine completed transactions
// count in public sales figures. A genuine sale is a completed order whose
// buyer is a real account: not an admin/test account and not the seller.
// Same rule as listing_has_genuine_sale() in migration 096.
export async function getGenuineCompletedSales(
  admin: SupabaseClient,
  sellerId: string,
): Promise<{ id: string; amount: number; listing_id: string }[]> {
  const { data: orders } = await admin
    .from("orders")
    .select("id, amount, buyer_id, listing_id")
    .eq("seller_id", sellerId)
    .eq("status", "completed");
  const rows = (orders ?? []).filter((o) => o.buyer_id && o.buyer_id !== sellerId);
  if (!rows.length) return [];
  const buyerIds = [...new Set(rows.map((o) => o.buyer_id as string))];
  const { data: admins } = await admin.from("profiles").select("id").in("id", buyerIds).eq("role", "admin");
  const adminIds = new Set((admins ?? []).map((p) => p.id as string));
  return rows
    .filter((o) => !adminIds.has(o.buyer_id as string))
    .map((o) => ({ id: o.id as string, amount: Number(o.amount), listing_id: o.listing_id as string }));
}
