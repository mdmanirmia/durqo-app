import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Dec 20, 2026: page and active-time tracking for signed-in users
// (user_page_views, migration 081), shown in Admin > Analytics.
// Anonymous visitors are ignored. Body:
//   { t: "view", id, visit, path }  -> a page was opened
//   { t: "beat", id, add }          -> seconds of active time on that page

function parseDevice(ua: string) {
  const inApp = /FBAN|FBAV|FB_IAB|FBIOS/.test(ua) ? "Facebook" : /Instagram/.test(ua) ? "Instagram" : /Messenger/.test(ua) ? "Messenger" : null;
  const device = /iPad|Tablet|Tab(?!le)/.test(ua) ? "tablet" : /Mobi|iPhone|Android/.test(ua) ? "phone" : "computer";
  const browser = inApp
    ? `${inApp} app`
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /OPR\/|Opera/.test(ua)
        ? "Opera"
        : /Edg\//.test(ua)
          ? "Edge"
          : /UCBrowser/.test(ua)
            ? "UC Browser"
            : /Firefox|FxiOS/.test(ua)
              ? "Firefox"
              : /Chrome|CriOS/.test(ua)
                ? "Chrome"
                : /Safari/.test(ua)
                  ? "Safari"
                  : "Other";
  return { device, browser, inApp };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  let body: {
    t?: string;
    id?: string;
    visit?: string;
    path?: string;
    add?: number;
    q?: string;
    src?: string;
    ft?: { source?: string; medium?: string; campaign?: string; referrer?: string; landing?: string; at?: string } | null;
  };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (!body?.id || !UUID.test(body.id)) return new NextResponse(null, { status: 204 });

  const supabase = await createClient();
  if (!supabase) return new NextResponse(null, { status: 204 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 204 });

  const admin = createAdminClient();
  if (!admin) return new NextResponse(null, { status: 204 });

  if (body.t === "view") {
    const path = String(body.path ?? "/").split("?")[0].slice(0, 300) || "/";
    const visit = String(body.visit ?? "").slice(0, 64) || body.id;
    const ua = req.headers.get("user-agent") ?? "";
    const d = parseDevice(ua);
    const clip = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : null);
    await admin.from("user_page_views").upsert(
      {
        id: body.id,
        user_id: user.id,
        visit_id: visit,
        path,
        query: clip(body.q, 300),
        source: clip(body.src, 60),
        device: d.device,
        browser: d.browser,
        in_app: d.inApp,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
    // Where this person first came from (kept once per user).
    if (body.ft && typeof body.ft.source === "string") {
      const at = body.ft.at && !Number.isNaN(Date.parse(body.ft.at)) ? body.ft.at : null;
      await admin.from("user_acquisition").upsert(
        {
          user_id: user.id,
          source: body.ft.source.slice(0, 60),
          medium: clip(body.ft.medium, 60),
          campaign: clip(body.ft.campaign, 120),
          referrer: clip(body.ft.referrer, 300),
          landing_path: clip(body.ft.landing, 300),
          first_seen_at: at,
        },
        { onConflict: "user_id", ignoreDuplicates: true }
      );
    }
  } else if (body.t === "beat") {
    const add = Math.max(0, Math.min(60, Math.round(Number(body.add) || 0)));
    if (add > 0) await admin.rpc("track_page_beat", { p_id: body.id, p_user: user.id, p_add: add });
  }
  return new NextResponse(null, { status: 204 });
}
