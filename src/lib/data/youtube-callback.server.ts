import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { exchangeCodeForTokens } from "@/lib/google-analytics";
import { YT_MONETARY_SCOPE } from "@/lib/youtube-connect";
import { syncYouTubeConnection } from "@/lib/data/youtube-sync.server";

// 28 Dec 2026: the YouTube half of /api/google-analytics/callback (state "yt:...").
export async function handleYouTubeCallback(url: URL, listingId: string, popup: boolean) {
  const done = (q: string) =>
    NextResponse.redirect(new URL(`${popup ? "/dashboard/seller/listings/youtube-connect/done" : "/dashboard/seller"}?${q}`, url.origin));
  const fail = (m: string) => done(`yt_error=${encodeURIComponent(m)}`);
  const oauthError = url.searchParams.get("error");
  if (oauthError) return fail(oauthError === "access_denied" ? "YouTube access was declined." : oauthError);
  const code = url.searchParams.get("code");
  if (!code) return fail("Something went wrong connecting YouTube.");

  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return fail("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: listing } = await supabase.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return fail("You don't own this listing.");

  try {
    const tokens = await exchangeCodeForTokens(url.origin, code);
    if (!tokens.refresh_token) return fail("Google didn't grant lasting access - please try connecting again.");
    const scopes = (tokens.scope ?? "").split(/\s+/);
    if (!scopes.some((s) => s.endsWith("/youtube.readonly")) || !scopes.some((s) => s.endsWith("/yt-analytics.readonly"))) {
      return fail("Please allow Durqo to see your channel and its analytics (read-only), then try again.");
    }
    const { error } = await admin.from("listing_youtube_connections").upsert({
      listing_id: listingId,
      seller_id: user.id,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      monetary_access: scopes.includes(YT_MONETARY_SCOPE),
      status: "active",
      error_message: null,
      connected_at: new Date().toISOString(),
    });
    if (error) return fail("Couldn't save the connection.");
    await syncYouTubeConnection(listingId);
    return done("yt_connected=1");
  } catch (err) {
    return fail(err instanceof Error ? err.message.slice(0, 200) : "Couldn't connect YouTube.");
  }
}
