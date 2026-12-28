import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { freshAccessToken, readGscReport } from "@/lib/integrations/google-extra.server";
import { gscSiteMatches } from "@/lib/google-extra-connect";

export const dynamic = "force-dynamic";

// 28 Dec 2026 (owner: "range change kora jabe GA er moto"): Search Console
// numbers for any range, read live from the seller's connected Search Console.
// Same visibility as the Google Analytics report: anyone for a live listing,
// otherwise only its seller (preview) or an admin. Never returns tokens.
const PRESETS: Record<string, { days: number; label: string }> = {
  "7d": { days: 7, label: "Last 7 days" },
  "30d": { days: 30, label: "Last 30 days" },
  "90d": { days: 90, label: "Last 90 days" },
  "12m": { days: 365, label: "Last 12 months" },
  "16m": { days: 486, label: "Last 16 months" },
};
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const listingId = url.searchParams.get("listingId");
  const range = url.searchParams.get("range") ?? "12m";
  if (!listingId) return NextResponse.json({ error: "Missing listing." }, { status: 400 });

  const now = new Date();
  let start: string;
  let end = iso(now);
  let label: string;
  if (range === "custom") {
    const s = url.searchParams.get("start");
    const e = url.searchParams.get("end");
    // Google keeps Search Console data for 16 months.
    const oldest = new Date(now.getTime() - 486 * 86400000);
    if (!isDate(s) || !isDate(e) || s > e || new Date(s) < oldest || new Date(e).getTime() > now.getTime() + 86400000) {
      return NextResponse.json({ error: "Pick dates within the last 16 months." }, { status: 400 });
    }
    start = s;
    end = e;
    label = `${s} – ${e}`;
  } else {
    const p = PRESETS[range];
    if (!p) return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
    start = iso(new Date(now.getTime() - p.days * 86400000));
    label = p.label;
  }

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Not available right now." }, { status: 503 });
  const { data: listing } = await admin.from("listings").select("id, status, seller_id, business_url").eq("id", listingId).maybeSingle();
  if (!listing) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let ok = listing.status === "published" || listing.status === "sold";
  if (!ok) {
    const supabase = await createClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    if (user) {
      if (user.id === listing.seller_id) ok = true;
      else {
        const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
        ok = me?.role === "admin";
      }
    }
  }
  if (!ok) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const { data: conn } = await admin.from("listing_gsc_connections").select("status, site_url, refresh_token").eq("listing_id", listingId).maybeSingle();
  if (!conn?.refresh_token || conn.status !== "active" || !conn.site_url || !gscSiteMatches(conn.site_url as string, listing.business_url as string | null)) {
    return NextResponse.json({ error: "This listing isn't connected to Search Console." }, { status: 404 });
  }
  try {
    const { accessToken } = await freshAccessToken(conn.refresh_token as string);
    const report = await readGscReport(accessToken, conn.site_url as string, start, end, label);
    return NextResponse.json(report);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message.slice(0, 200) : "Couldn't read Search Console." }, { status: 502 });
  }
}
