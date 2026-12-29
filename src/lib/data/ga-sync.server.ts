import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshAccessToken, runGa4FormTotals, runGa4Report } from "@/lib/google-analytics";
import { autoVerifyTrafficFromGa } from "@/lib/data/ga-auto-verify.server";

// Shared by the OAuth callback (first sync right after connecting), the
// on-demand /api/google-analytics/sync route (seller's "Re-sync" button),
// and the daily cron job (src/app/api/cron/sync/route.ts, Sep 5 2026 —
// runs this for every connected listing once a day, matching the
// "auto-updates" cadence Flippa's own integration uses). Always refreshes
// the access token first — GA4 access tokens are short-lived (~1hr), so a
// stored one is almost always stale by the time this runs.
export async function syncListingGaStats(listingId: string): Promise<void> {
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend isn't connected yet.");

  const { data: connection } = await admin
    .from("listing_ga_connections")
    .select("ga_property_id, refresh_token")
    .eq("listing_id", listingId)
    .single();

  if (!connection?.ga_property_id || !connection.refresh_token) {
    throw new Error("This listing doesn't have a Google Analytics property selected yet.");
  }

  try {
    const fresh = await refreshAccessToken(connection.refresh_token);
    const report = await runGa4Report(connection.ga_property_id, fresh.access_token, {
      startDate: "90daysAgo",
      endDate: "today",
    });

    await admin
      .from("listing_ga_connections")
      .update({
        access_token: fresh.access_token,
        token_expires_at: new Date(Date.now() + fresh.expires_in * 1000).toISOString(),
        status: "active",
        error_message: null,
        last_synced_at: new Date().toISOString(),
      })
      .eq("listing_id", listingId);

    await admin.from("listing_ga_public_stats").upsert({
      listing_id: listingId,
      date_range_label: "Last 90 days",
      page_views: report.pageViews,
      unique_visitors: report.uniqueVisitors,
      sessions: report.sessions,
      bounce_rate: report.bounceRate,
      avg_session_seconds: report.avgSessionSeconds,
      daily_page_views: report.dailyPageViews,
      traffic_acquisition: report.trafficAcquisition,
      session_sources: report.sessionSources,
      traffic_by_country: report.trafficByCountry,
      top_pages: report.topPages,
      last_synced_at: new Date().toISOString(),
    });

    // 28 Dec 2026 (owner): the Google Analytics numbers in the listing form are
    // locked while connected and kept current here, every day.
    try {
      const ft = await runGa4FormTotals(connection.ga_property_id, fresh.access_token);
      await admin.from("listing_ga_connections").update({ ga_form_totals: ft }).eq("listing_id", listingId);
      await admin.from("listing_seo_data").upsert(
        { listing_id: listingId, ga_total_users: ft.totalUsers, ga_new_users: ft.newUsers, ga_total_page_views: ft.pageViews, ga_avg_engagement_seconds: ft.avgEngagementSeconds },
        { onConflict: "listing_id" }
      );
    } catch (e) {
      console.warn("[ga-sync] form totals failed:", e);
    }

    // The listing page's initial GA snapshot comes from listing_ga_public_stats
    // read at render time — harmless to skip while /listing/[id] stays
    // force-dynamic, but this keeps the page correct even if that changes.
    revalidatePath("/listing/[slug]", "page");
    // 26 Dec 2026: a working GA connection verifies traffic automatically.
    // Never let a verification hiccup turn a good sync into an error.
    try {
      await autoVerifyTrafficFromGa(listingId);
    } catch (e) {
      console.warn("[ga-sync] auto traffic verification failed:", e);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed.";
    await admin
      .from("listing_ga_connections")
      .update({ status: "error", error_message: message })
      .eq("listing_id", listingId);
    throw err;
  }
}
