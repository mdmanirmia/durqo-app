import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { offerAgreementSigned } from "@/lib/agreement.server";

// Step 12 (26 Dec 2026): checkout at an accepted offer's price. Checked on
// the server for every payment route (the database guard checks again):
// it must be this buyer's accepted, unexpired offer on this listing, and
// both the buyer and the seller must have a verified ID (owner decision).
export async function offerCheckoutPrice(
  buyerId: string,
  listingId: string,
  offerId: string
): Promise<{ ok: true; price: number } | { ok: false; error: string }> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Offers aren't available right now." };
  const { data: o } = await admin
    .from("listing_offers")
    .select("id, buyer_id, seller_id, listing_id, amount, status, pay_by")
    .eq("id", offerId)
    .maybeSingle();
  if (!o || o.buyer_id !== buyerId || o.listing_id !== listingId) return { ok: false, error: "Offer not found." };
  if (o.status !== "accepted" || !o.pay_by || new Date(o.pay_by as string).getTime() <= Date.now()) {
    return { ok: false, error: "This offer is no longer open for payment." };
  }
  const { data: people } = await admin.from("profiles").select("id, is_verified").in("id", [o.buyer_id, o.seller_id]);
  const verified = new Map((people ?? []).map((p) => [p.id as string, !!p.is_verified]));
  if (!verified.get(o.buyer_id as string)) {
    return { ok: false, error: "Please verify your ID before paying. It's required for both sides when a deal starts." };
  }
  if (!verified.get(o.seller_id as string)) {
    return { ok: false, error: "The seller's ID isn't verified yet, so this deal can't be paid. Durqo has been told." };
  }
  // Step 15 (Dec 26, 2026): every paid offer has a purchase agreement signed by both sides.
  if (!(await offerAgreementSigned(admin, offerId))) {
    return { ok: false, error: "Both of you need to sign the purchase agreement in the private deal room before paying." };
  }
  return { ok: true, price: Number(o.amount) };
}
