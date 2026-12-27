import { notFound } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import DealRoomView from "@/components/deals/DealRoomView";
import { ADMIN_NAV, BUYER_NAV, SELLER_NAV } from "@/lib/dashboard-nav";
import { requireSession } from "@/lib/auth/require-session";
import { loadRoomView } from "@/lib/deal-room.server";

// Step 14 (Dec 26, 2026): private document room for an accepted offer.
export const dynamic = "force-dynamic";
export const metadata = { title: "Private deal room | Durqo", robots: { index: false, follow: false } };

export default async function DealRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireSession();
  const { roomId } = await params;
  const room = await loadRoomView(roomId);
  if (!room) notFound();
  const nav = room.side === "admin" ? ADMIN_NAV : room.side === "buyer" ? BUYER_NAV : SELLER_NAV;
  const title = room.side === "admin" ? "Admin Dashboard" : room.side === "buyer" ? "Buyer Dashboard" : "Seller Dashboard";
  return (
    <DashboardShell
      title={title}
      nav={nav}
      switchHref={room.side === "seller" ? "/dashboard/buyer" : "/dashboard/seller"}
      switchLabel={room.side === "seller" ? "Go to Buyer Dashboard" : "Go to Seller Dashboard"}
    >
      <DealRoomView room={room} />
    </DashboardShell>
  );
}
