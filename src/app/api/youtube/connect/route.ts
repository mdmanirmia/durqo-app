import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGoogleOAuthConfig } from "@/lib/google-analytics";
import { buildYouTubeAuthUrl } from "@/lib/youtube-connect";

// 28 Dec 2026: "Connect YouTube" (Add New Business form or the listing).
// Checks the caller owns the listing, then sends them to Google's consent screen.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const listingId = url.searchParams.get("listingId");
  const popup = url.searchParams.get("popup") === "1";
  const fail = (msg: string) =>
    NextResponse.redirect(new URL(`${popup ? "/dashboard/seller/listings/youtube-connect/done" : "/dashboard/seller"}?yt_error=${encodeURIComponent(msg)}`, url.origin));
  if (!listingId) return fail("Missing listing.");
  if (!getGoogleOAuthConfig()) return fail("YouTube connection isn't set up yet.");
  const supabase = await createClient();
  if (!supabase) return fail("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: listing } = await supabase.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return fail("You don't own this listing.");
  return NextResponse.redirect(buildYouTubeAuthUrl(url.origin, listingId, popup));
}
