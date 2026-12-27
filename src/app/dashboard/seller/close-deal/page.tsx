import { headers } from "next/headers";
import DashboardShell from "@/components/dashboard/DashboardShell";
import CloseDealView, { type SellerInvite, type SellerListingOption } from "@/components/deals/CloseDealView";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Step 16 (Dec 26, 2026): Close a Deal (private invite to a buyer met elsewhere).
export const dynamic = "force-dynamic";

export default async function CloseDealPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  let listings: SellerListingOption[] = [];
  let invites: SellerInvite[] = [];
  if (supabase && admin && user) {
    const [{ data: ls }, { data: inv }] = await Promise.all([
      supabase.from("listings").select("id, title, price, discounted_price").eq("seller_id", user.id).eq("status", "published").order("created_at", { ascending: false }),
      admin.from("deal_invites").select("id, token, amount, buyer_email, status, expires_at, created_at, offer_id, listings(title)").eq("seller_id", user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    listings = (ls ?? []).map((l) => ({ id: l.id as string, title: l.title as string, price: Number(l.discounted_price ?? l.price) }));
    invites = (inv ?? []).map((i) => {
      const l = (Array.isArray(i.listings) ? i.listings[0] : i.listings) as { title?: string } | null;
      return {
        id: i.id as string,
        token: i.token as string,
        listingTitle: l?.title ?? "Listing",
        amount: Number(i.amount),
        buyer_email: (i.buyer_email as string) ?? null,
        status: i.status as string,
        expires_at: i.expires_at as string,
        created_at: i.created_at as string,
        offer_id: (i.offer_id as string) ?? null,
      };
    });
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "www.durqo.com"}`;
  return (
    <DashboardShell title="Seller Dashboard" icon="store" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <CloseDealView listings={listings} invites={invites} origin={origin} />
    </DashboardShell>
  );
}
