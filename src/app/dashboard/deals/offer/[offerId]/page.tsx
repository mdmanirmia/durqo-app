import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/require-session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureRoom } from "@/lib/deal-room.server";

// Step 14 (Dec 26, 2026): "Open private deal room" from an accepted offer.
// Creates the room the first time, for the offer's buyer or seller only.
export const dynamic = "force-dynamic";

export default async function OpenDealRoom({ params }: { params: Promise<{ offerId: string }> }) {
  await requireSession();
  const { offerId } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!admin || !user) notFound();
  const { data: o } = await admin.from("listing_offers").select("buyer_id, seller_id").eq("id", offerId).maybeSingle();
  if (!o || (o.buyer_id !== user.id && o.seller_id !== user.id)) notFound();
  const roomId = await ensureRoom(admin, offerId);
  if (!roomId) notFound();
  redirect(`/dashboard/deals/${roomId}`);
}
