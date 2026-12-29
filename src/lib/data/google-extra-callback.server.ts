import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { exchangeCodeForTokens } from "@/lib/google-analytics";
import { encryptSecret } from "@/lib/integrations/crypto";
import { GX_LABEL, GX_SCOPES, type GoogleExtraKind } from "@/lib/google-extra-connect";
import { syncGscConnection } from "@/lib/integrations/google-extra.server";
import { syncIncomeConnection } from "@/lib/integrations/income-sync.server";

// 28 Dec 2026: the Search Console / AdSense / AdMob half of
// /api/google-analytics/callback (state "gx:<kind>:<listingId>").
export async function handleGoogleExtraCallback(url: URL, kind: GoogleExtraKind, listingId: string, popup: boolean) {
  const label = GX_LABEL[kind];
  const done = (q: string) =>
    NextResponse.redirect(new URL(`${popup ? "/dashboard/seller/listings/google-connect/done" : "/dashboard/seller"}?kind=${kind}&${q}`, url.origin));
  const fail = (m: string) => done(`gx_error=${encodeURIComponent(m)}`);
  const oauthError = url.searchParams.get("error");
  if (oauthError) return fail(oauthError === "access_denied" ? `${label} access was declined.` : oauthError);
  const code = url.searchParams.get("code");
  if (!code) return fail(`Something went wrong connecting ${label}.`);

  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return fail("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: listing } = await admin.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return fail("You don't own this listing.");

  try {
    const tokens = await exchangeCodeForTokens(url.origin, code);
    if (!tokens.refresh_token) return fail("Google didn't grant lasting access - please try connecting again.");
    if (!(tokens.scope ?? "").split(/\s+/).includes(GX_SCOPES[kind])) {
      return fail(`Please allow Durqo to read ${label} (read-only), then try again.`);
    }
    if (kind === "gsc") {
      const { error } = await admin.from("listing_gsc_connections").upsert({
        listing_id: listingId,
        seller_id: user.id,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
        site_url: null,
        status: "active",
        error_message: null,
        connected_at: new Date().toISOString(),
      });
      if (error) return fail("Couldn't save the connection.");
      const totals = await syncGscConnection(listingId);
      return done(totals ? "gx_connected=1" : "gx_connected=1&gx_choose=1");
    }
    const { error } = await admin.from("listing_income_connections").upsert(
      {
        listing_id: listingId,
        provider: kind,
        seller_id: user.id,
        credentials_enc: encryptSecret(JSON.stringify({ refresh_token: tokens.refresh_token })),
        store_url: null,
        status: "active",
        error_message: null,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "listing_id,provider" }
    );
    if (error) return fail("Couldn't save the connection.");
    await syncIncomeConnection(listingId, kind);
    return done("gx_connected=1");
  } catch (err) {
    return fail(err instanceof Error ? err.message.slice(0, 200) : `Couldn't connect ${label}.`);
  }
}
