import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gscSiteMatches } from "@/lib/google-extra-connect";

// 28 Dec 2026 (owner: "connected hole image ar loom deyar dorkar nei"):
// which numbers of a listing are read from a working connection, so forms
// don't ask for screenshots or a Loom for them.
export type ListingConnections = {
  /** e.g. "YouTube Analytics + Stripe"; null when income isn't connected. */
  income: string | null;
  ga: boolean;
  gsc: boolean;
  /** YouTube channel connected (views read daily). */
  youtube: boolean;
};

const NAME: Record<string, string> = { stripe: "Stripe", woocommerce: "WooCommerce", adsense: "Google AdSense", admob: "AdMob" };

export async function loadListingConnections(listingId: string): Promise<ListingConnections> {
  const admin = createAdminClient();
  if (!admin) return { income: null, ga: false, gsc: false, youtube: false };
  const [{ data: l }, { data: yt }, { data: inc }, { data: incRows }, { data: ga }, { data: gsc }] = await Promise.all([
    admin.from("listings").select("business_url").eq("id", listingId).maybeSingle(),
    admin.from("listing_youtube_connections").select("status, monetary_access, totals").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_income_connections").select("provider").eq("listing_id", listingId).eq("status", "active"),
    admin.from("listing_connected_income").select("provider, currency").eq("listing_id", listingId),
    admin.from("listing_ga_connections").select("status, ga_property_id").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_gsc_connections").select("status, site_url").eq("listing_id", listingId).maybeSingle(),
  ]);
  const sources: string[] = [];
  const ytRev = yt?.status === "active" && yt.monetary_access && (yt.totals as { revenueByMonth?: unknown } | null)?.revenueByMonth;
  if (ytRev) sources.push("YouTube Analytics");
  for (const c of inc ?? []) {
    if ((incRows ?? []).some((r) => r.provider === c.provider && String(r.currency).toUpperCase() === "USD")) sources.push(NAME[c.provider as string] ?? String(c.provider));
  }
  return {
    income: sources.length ? sources.join(" + ") : null,
    ga: ga?.status === "active" && !!ga.ga_property_id,
    gsc: gsc?.status === "active" && !!gsc.site_url && gscSiteMatches(gsc.site_url as string, (l?.business_url as string | null) ?? null),
    youtube: yt?.status === "active",
  };
}
