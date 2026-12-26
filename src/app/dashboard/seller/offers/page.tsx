import DashboardShell from "@/components/dashboard/DashboardShell";
import OffersView from "@/components/offers/OffersView";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { loadMyOffers } from "@/lib/offers.server";

// Step 12 (Dec 26, 2026): offers and price talks.
export const dynamic = "force-dynamic";

export default async function SellerOffersPage() {
  const { offers } = await loadMyOffers("seller");
  return (
    <DashboardShell title="Seller Dashboard" icon="store" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <OffersView offers={offers} side="seller" />
    </DashboardShell>
  );
}
