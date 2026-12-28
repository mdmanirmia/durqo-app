import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// 28 Dec 2026: the seller removes the YouTube connection (tokens deleted).
export async function POST(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Not available right now." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const listingId: string | undefined = body?.listingId;
  if (!listingId) return NextResponse.json({ error: "Missing listing." }, { status: 400 });
  const { data: listing } = await admin.from("listings").select("seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  await admin.from("listing_youtube_connections").delete().eq("listing_id", listingId);
  return NextResponse.json({ ok: true });
}
