import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Dec 20, 2026: page and active-time tracking for signed-in users
// (user_page_views, migration 081), shown in Admin > Analytics.
// Anonymous visitors are ignored. Body:
//   { t: "view", id, visit, path }  -> a page was opened
//   { t: "beat", id, add }          -> seconds of active time on that page

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  let body: { t?: string; id?: string; visit?: string; path?: string; add?: number };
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
    await admin.from("user_page_views").upsert(
      { id: body.id, user_id: user.id, visit_id: visit, path },
      { onConflict: "id", ignoreDuplicates: true }
    );
  } else if (body.t === "beat") {
    const add = Math.max(0, Math.min(60, Math.round(Number(body.add) || 0)));
    if (add > 0) await admin.rpc("track_page_beat", { p_id: body.id, p_user: user.id, p_add: add });
  }
  return new NextResponse(null, { status: 204 });
}
