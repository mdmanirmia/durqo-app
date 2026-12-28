import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Removes a listing's Google Analytics connection: deletes the stored token
// (not revoked at Google, see below), the connection row and the public stats
// row, so the listing page falls back to the manual GA section.
export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Backend isn't connected yet." }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "You need to be logged in." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const listingId: string | undefined = body?.listingId;
  if (!listingId) return NextResponse.json({ error: "Missing listingId." }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Backend isn't connected yet." }, { status: 500 });

  const { data: connection } = await admin
    .from("listing_ga_connections")
    .select("seller_id, refresh_token, access_token")
    .eq("listing_id", listingId)
    .single();
  if (!connection || connection.seller_id !== userData.user.id) {
    return NextResponse.json({ error: "You don't own this listing." }, { status: 403 });
  }

  // 28 Dec 2026: no revoke at Google. Analytics, YouTube, Search Console,
  // AdSense and AdMob share one Google sign-in, and revoking one token ends
  // them all for that account. The stored token is deleted here instead.

  await admin.from("listing_ga_connections").delete().eq("listing_id", listingId);
  await admin.from("listing_ga_public_stats").delete().eq("listing_id", listingId);

  // Sep 16, 2026 slug-URL change: revalidate by dynamic route pattern
  // rather than a literal path.
  revalidatePath("/listing/[slug]", "page");

  return NextResponse.json({ ok: true });
}
