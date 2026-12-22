import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Dec 21, 2026: Refer & Earn link visits (migration 088). The browser sends
// { code, vid, path } once when a page is opened with ?ref=CODE. One row per
// visitor per referrer (unique), so refreshes and repeat visits count once.
// Link-preview fetchers (Facebook, WhatsApp, LinkedIn...) don't run this
// script, and known bots are filtered by user agent as a second guard.
// Clicks by the referrer themselves are ignored.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|twitter|linkedin|slack|discord|embedly|preview|headless|lighthouse|python|curl|wget|httpclient|axios|node-fetch|go-http/i;
const CODE = /^[a-z0-9]{4,24}$/;
const VID = /^[a-z0-9-]{16,64}$/i;

export async function POST(req: NextRequest) {
  let body: { code?: string; vid?: string; path?: string };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const code = String(body?.code ?? "").toLowerCase();
  const vid = String(body?.vid ?? "");
  if (!CODE.test(code) || !VID.test(vid)) return new NextResponse(null, { status: 204 });
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return new NextResponse(null, { status: 204 });

  const admin = createAdminClient();
  if (!admin) return new NextResponse(null, { status: 204 });
  const { data: owner } = await admin.from("referral_codes").select("user_id").eq("code", code).maybeSingle();
  if (!owner?.user_id) return new NextResponse(null, { status: 204 });

  const supabase = await createClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.id === owner.user_id) return new NextResponse(null, { status: 204 });
  }

  const device = /iPad|Tablet/.test(ua) ? "tablet" : /Mobi|iPhone|Android/.test(ua) ? "phone" : "computer";
  const path = String(body.path ?? "/").split("?")[0].slice(0, 200) || "/";
  await admin
    .from("referral_visits")
    .upsert({ referrer_id: owner.user_id, code, visitor_id: vid, device, landing_path: path }, { onConflict: "referrer_id,visitor_id", ignoreDuplicates: true });
  return new NextResponse(null, { status: 204 });
}
