import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGoogleOAuthConfig } from "@/lib/google-analytics";
import { buildGoogleExtraAuthUrl, isGoogleExtraKind } from "@/lib/google-extra-connect";

// 28 Dec 2026: "Connect Search Console / AdSense / AdMob". Checks the caller
// owns the listing, then sends them to Google's consent screen.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const listingId = url.searchParams.get("listingId");
  const kind = url.searchParams.get("kind");
  const popup = url.searchParams.get("popup") === "1";
  const fail = (msg: string) =>
    NextResponse.redirect(
      new URL(`${popup ? "/dashboard/seller/listings/google-connect/done" : "/dashboard/seller"}?kind=${kind ?? ""}&gx_error=${encodeURIComponent(msg)}`, url.origin)
    );
  if (!listingId || !isGoogleExtraKind(kind)) return fail("Missing listing.");
  if (!getGoogleOAuthConfig()) return fail("Google sign-in isn't set up yet.");
  const supabase = await createClient();
  if (!supabase) return fail("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: listing } = await supabase.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return fail("You don't own this listing.");
  return NextResponse.redirect(buildGoogleExtraAuthUrl(url.origin, kind, listingId, popup));
}
