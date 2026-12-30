import DashboardShell from "@/components/dashboard/DashboardShell";
import OffersView from "@/components/offers/OffersView";
import { BUYER_NAV } from "@/lib/dashboard-nav";
import { loadMyOffers } from "@/lib/offers.server";
import { escrowConfirmed } from "@/lib/payment-providers";

// Step 12 (Dec 26, 2026): offers and price talks.
export const dynamic = "force-dynamic";

export default async function BuyerOffersPage() {
  const { offers } = await loadMyOffers("buyer");
  return (
    <DashboardShell title="Buyer Dashboard" icon="shoppingBag" nav={BUYER_NAV} switchHref="/dashboard/seller" switchLabel="Go to Seller Dashboard">
      <OffersView offers={offers} side="buyer" showEscrow={escrowConfirmed()} />
    </DashboardShell>
  );
}
