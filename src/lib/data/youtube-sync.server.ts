import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshAccessToken } from "@/lib/google-analytics";
import { channelMatchesUrl, fetchMyChannel, fetchYtTotals, ytRevenueVerifiable, type YtTotals } from "@/lib/youtube-connect";

// 28 Dec 2026 (owner): a connected YouTube channel verifies traffic (views)
// and, for monetized channels where the seller allowed it, revenue,
// automatically, like Google Analytics and Stripe. Ownership still needs an
// admin's one-click confirmation that the channel is the listing's channel.
const RENEW_DAYS = 20;

async function autoVerify(listingId: string, type: "traffic" | "revenue", t: YtTotals, summary: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: current } = await admin
    .from("listing_verifications")
    .select("verified_at")
    .eq("listing_id", listingId)
    .eq("check_type", type)
    .eq("status", "verified")
    .eq("method", "youtube_connected")
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const age = current?.verified_at ? (Date.now() - new Date(current.verified_at as string).getTime()) / 86400000 : Infinity;
  if (age < RENEW_DAYS) return;
  const [ty, tm] = t.to.split("-").map(Number);
  await admin.from("listing_verifications").insert({
    listing_id: listingId,
    check_type: type,
    status: "verified",
    source_kind: "connected_source",
    provider: "youtube",
    method: "youtube_connected",
    period_start: `${t.from}-01`,
    period_end: new Date(Date.UTC(ty, tm, 0)).toISOString().slice(0, 10),
    public_summary: summary,
    expires_at: null,
  });
}

export async function syncYouTubeConnection(listingId: string): Promise<YtTotals | null> {
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend isn't connected yet.");
  const { data: conn } = await admin
    .from("listing_youtube_connections")
    .select("refresh_token, monetary_access")
    .eq("listing_id", listingId)
    .maybeSingle();
  if (!conn?.refresh_token) throw new Error("YouTube isn't connected.");
  const { data: listing } = await admin.from("listings").select("business_url").eq("id", listingId).maybeSingle();
  try {
    const fresh = await refreshAccessToken(conn.refresh_token as string);
    const channel = await fetchMyChannel(fresh.access_token);
    if (!channel) throw new Error("No YouTube channel on that Google account.");
    const totals = { ...(await fetchYtTotals(fresh.access_token, !!conn.monetary_access)), channel };
    await admin
      .from("listing_youtube_connections")
      .update({
        access_token: fresh.access_token,
        token_expires_at: new Date(Date.now() + fresh.expires_in * 1000).toISOString(),
        channel_id: channel.id,
        channel_title: channel.title,
        channel_handle: channel.handle,
        channel_url_matches: channelMatchesUrl(listing?.business_url as string | null, channel),
        status: "active",
        error_message: null,
        last_synced_at: new Date().toISOString(),
        totals,
      })
      .eq("listing_id", listingId);
    try {
      if (totals.views > 0) {
        await autoVerify(listingId, "traffic", totals, "Views, watch time and subscribers read automatically from the channel's YouTube Analytics, connected by the seller.");
      }
      if (ytRevenueVerifiable(totals)) {
        const months = Object.values(totals.revenueByMonth ?? {});
        const avg = months.reduce((a, b) => a + b, 0) / Math.max(1, months.length);
        await autoVerify(
          listingId,
          "revenue",
          totals,
          `Income read automatically from YouTube Analytics (estimated revenue): about $${Math.round(avg).toLocaleString("en-US")} a month on average.`
        );
      }
    } catch (e) {
      console.warn("[youtube-sync] auto verification failed:", e);
    }
    revalidatePath("/listing/[slug]", "page");
    return totals;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed.";
    await admin.from("listing_youtube_connections").update({ status: "error", error_message: message }).eq("listing_id", listingId);
    throw err;
  }
}
