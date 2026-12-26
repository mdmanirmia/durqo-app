import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { OfferRow, Side } from "@/lib/offers";

export type OfferView = OfferRow & { listingTitle: string; listingSlug: string | null; listingStatus: string; meVerified: boolean };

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
  return { offers, signedIn: true };
}
