import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncYouTubeConnection } from "@/lib/data/youtube-sync.server";

export const dynamic = "force-dynamic";

// 28 Dec 2026: what the form shows once YouTube is connected. ?refresh=1
// reads YouTube again. Only the listing's seller can ask; tokens stay here.
export async function GET(request: Request) {
  const u = new URL(request.url);
  const listingId = u.searchParams.get("listingId");
  if (!listingId) return NextResponse.json({ error: "Missing listing." }, { status: 400 });
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Not available right now." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const { data: listing } = await admin.from("listings").select("seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  // A connection made before the channel's public numbers were stored is read again once.
  const { data: had } = await admin.from("listing_youtube_connections").select("totals").eq("listing_id", listingId).maybeSingle();
  const needsChannel = !!had && !(had.totals as { channel?: unknown } | null)?.channel;
  if (u.searchParams.get("refresh") === "1" || needsChannel) {
    try {
      await syncYouTubeConnection(listingId);
    } catch {
      // the stored status/error below tells the seller
    }
  }
  const { data: c } = await admin
    .from("listing_youtube_connections")
    .select("status, error_message, channel_title, channel_handle, channel_url_matches, monetary_access, totals")
    .eq("listing_id", listingId)
    .maybeSingle();
  if (!c) return NextResponse.json({ connected: false });
  return NextResponse.json({
    connected: true,
    status: c.status,
    error: c.error_message,
    channel: c.channel_title,
    handle: c.channel_handle,
    matches: c.channel_url_matches,
    monetary: c.monetary_access,
    totals: c.totals,
  });
}
