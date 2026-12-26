import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { unsubscribeToken } from "@/lib/new-listing-alerts";

// Dec 25, 2026: one-click unsubscribe from the daily new-listing email.
// GET from the email's link shows a confirmation page; POST is the
// List-Unsubscribe-Post one-click that Gmail and Yahoo send.
export const dynamic = "force-dynamic";

async function optOut(url: URL) {
  const u = url.searchParams.get("u") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(u) || t !== unsubscribeToken(u)) return false;
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("profiles").update({
    listing_alerts_opt_out: true,
    // Step 1 (CASL): keep a record of the "no" and where it came from.
    marketing_consent: false,
    marketing_consent_at: new Date().toISOString(),
    marketing_consent_source: "unsubscribe_link",
  }).eq("id", u);
  return !error;
}

function page(ok: boolean) {
  const body = ok
    ? `<h1>You're unsubscribed</h1><p>You won't get new-listing or other marketing emails from Durqo any more. You can turn them back on any time in Account settings. Account emails (messages, payments, security) still arrive as usual.</p>`
    : `<h1>Link not valid</h1><p>This unsubscribe link is broken or expired. Write to <a href="mailto:support@durqo.com">support@durqo.com</a> and we'll take care of it.</p>`;
  return new NextResponse(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/><title>Durqo</title>
<style>body{margin:0;background:#EEF2F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A}
.c{max-width:460px;margin:12vh auto;background:#fff;border-radius:18px;padding:32px;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)}
.l{font-size:22px;font-weight:800;letter-spacing:-.02em}.l span{color:#10B981}h1{font-size:22px;margin:22px 0 8px}p{color:#475569;line-height:1.6;font-size:15px}
a.b{display:inline-block;margin-top:14px;background:#10B981;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px}</style></head>
<body><div class="c"><div class="l">durqo<span>.</span></div>${body}<a class="b" href="https://www.durqo.com/buy">Browse listings</a></div></body></html>`,
    { status: ok ? 200 : 400, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function GET(request: Request) {
  return page(await optOut(new URL(request.url)));
}

export async function POST(request: Request) {
  const ok = await optOut(new URL(request.url));
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}
