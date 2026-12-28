import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 21 (Dec 26, 2026): when a business changes hands on Durqo, the old
// owner's connections (their Google Analytics login and their Stripe /
// WooCommerce keys) are ended and their keys deleted. The monthly numbers
// already read stay on the Passport as the business's history. A
// connection the new owner makes after the handover is not touched.
export async function endOldOwnerConnections(admin: AdminClient) {
  const { data: handovers } = await admin.from("passport_owners").select("listing_id, since").eq("via", "bought_on_durqo");
  if (!handovers?.length) return { ended: 0 };
  const latest = new Map<string, string>();
  for (const h of handovers) {
    const prev = latest.get(h.listing_id as string);
    if (!prev || (h.since as string) > prev) latest.set(h.listing_id as string, h.since as string);
  }
  let ended = 0;
  for (const [listingId, since] of latest) {
    const { data: inc } = await admin
      .from("listing_income_connections")
      .update({ status: "ended", credentials_enc: "", error_message: "Ended when the business was sold on Durqo." })
      .eq("listing_id", listingId)
      .neq("status", "ended")
      .lt("connected_at", since)
      .select("provider");
    const { data: ga } = await admin
      .from("listing_ga_connections")
      .update({ status: "disconnected", access_token: null, refresh_token: null })
      .eq("listing_id", listingId)
      .neq("status", "disconnected")
      .lt("connected_at", since)
      .select("listing_id");
    // 28 Dec 2026: the previous owner's YouTube connection too (tokens removed).
    const { data: yt } = await admin
      .from("listing_youtube_connections")
      .delete()
      .eq("listing_id", listingId)
      .lt("connected_at", since)
      .select("listing_id");
    ended += (inc?.length ?? 0) + (ga?.length ?? 0) + (yt?.length ?? 0);
  }
  return { ended };
}
