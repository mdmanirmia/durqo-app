import DashboardShell from "@/components/dashboard/DashboardShell";
import BuyerFundsView, { type BuyerFundsRow } from "@/components/funds/BuyerFundsView";
import { BUYER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentFunds } from "@/lib/funds";

// Step 17 (Dec 26, 2026): buyer's proof of funds.
export const dynamic = "force-dynamic";

function requestNow() {
  return Date.now();
}

export default async function BuyerFundsPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const { data } =
    admin && user
      ? await admin
          .from("buyer_funds_proofs")
          .select("id, doc_kind, declared_amount_usd, status, verified_amount_usd, review_note, expires_at, created_at, reviewed_at")
          .eq("buyer_id", user.id)
          .neq("status", "removed")
          .order("created_at", { ascending: false })
          .limit(20)
      : { data: [] };
  const rows = (data ?? []) as (BuyerFundsRow & { reviewed_at: string | null })[];
  const current = currentFunds(rows.map((r) => ({ ...r, verified_amount_usd: r.verified_amount_usd == null ? null : Number(r.verified_amount_usd) })), requestNow());
  return (
    <DashboardShell title="Buyer Dashboard" icon="shoppingBag" nav={BUYER_NAV} switchHref="/dashboard/seller" switchLabel="Go to Seller Dashboard">
      <BuyerFundsView rows={rows} current={current} />
    </DashboardShell>
  );
}
