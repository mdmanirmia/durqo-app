import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshAccessToken, runGa4FormTotals } from "@/lib/google-analytics";

export const dynamic = "force-dynamic";

// 28 Dec 2026: fills the Add New Business form's "Google Analytics Data"
// numbers (last 12 months) once the seller connects Google Analytics from
// inside the form. Only the listing's own seller can ask; tokens never
// leave the server.
export async function GET(request: Request) {
  const listingId = new URL(request.url).searchParams.get("listingId");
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
  const { data: conn } = await admin
    .from("listing_ga_connections")
    .select("ga_property_id, ga_property_display_name, refresh_token, status")
    .eq("listing_id", listingId)
    .maybeSingle();
  if (!conn?.ga_property_id || !conn.refresh_token) return NextResponse.json({ connected: false });
  try {
    const fresh = await refreshAccessToken(conn.refresh_token);
    const totals = await runGa4FormTotals(conn.ga_property_id, fresh.access_token);
    // 28 Dec 2026: kept so the locked form numbers can be put back after a save.
    await admin.from("listing_ga_connections").update({ ga_form_totals: totals }).eq("listing_id", listingId);
    return NextResponse.json({ connected: true, property: conn.ga_property_display_name, totals });
  } catch {
    return NextResponse.json({ connected: true, property: conn.ga_property_display_name, totals: null });
  }
}
