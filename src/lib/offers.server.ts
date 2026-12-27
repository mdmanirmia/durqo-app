import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { OfferRow, Side } from "@/lib/offers";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentFunds } from "@/lib/funds";

export type OfferView = OfferRow & { listingTitle: string; listingSlug: string | null; listingStatus: string; meVerified: boolean; buyerFunds?: { amount: number; until: string } | null };

// Step 12 (26 Dec 2026): the signed-in user's offers on one side (RLS: only
// the buyer and the seller can read an offer).
export async function loadMyOffers(side: Side): Promise<{ offers: OfferView[]; signedIn: boolean }> {
  const supabase = await createClient();
  if (!supabase) return { offers: [], signedIn: false };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { offers: [], signedIn: false };
  const [{ data }, { data: me }] = await Promise.all([
    supabase
      .from("listing_offers")
      .select("*, listings(title, slug, status)")
      .eq(side === "buyer" ? "buyer_id" : "seller_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase.from("profiles").select("is_verified").eq("id", user.id).maybeSingle(),
  ]);
  const offers = (data ?? []).map((r) => {
    const l = (Array.isArray(r.listings) ? r.listings[0] : r.listings) as { title?: string; slug?: string | null; status?: string } | null;
    return {
      ...(r as OfferRow),
      amount: Number(r.amount),
      asking_price: Number(r.asking_price),
      history: (r.history ?? []) as OfferRow["history"],
      listingTitle: l?.title ?? "Listing",
      listingSlug: l?.slug ?? null,
      listingStatus: l?.status ?? "",
      meVerified: !!me?.is_verified,
    };
  });
  // Step 17 (Dec 26, 2026): sellers see each buyer's verified funds (amount only, never the document).
  if (side === "seller" && offers.length) {
    const admin = createAdminClient();
    if (admin) {
      const buyerIds = [...new Set(offers.map((o) => o.buyer_id))];
      const { data: proofs } = await admin
        .from("buyer_funds_proofs")
        .select("buyer_id, status, verified_amount_usd, expires_at, reviewed_at")
        .in("buyer_id", buyerIds)
        .eq("status", "verified");
      const now = Date.now();
      for (const o of offers) {
        const mine = (proofs ?? []).filter((p) => p.buyer_id === o.buyer_id).map((p) => ({ status: p.status as string, verified_amount_usd: p.verified_amount_usd == null ? null : Number(p.verified_amount_usd), expires_at: p.expires_at as string | null, reviewed_at: p.reviewed_at as string | null }));
        (o as OfferView).buyerFunds = currentFunds(mine, now);
      }
    }
  }
  return { offers, signedIn: true };
}
