import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { loadAlertListings, unsubscribeUrl } from "@/lib/new-listing-alerts";
import { newListingAlertSubject, renderNewListingAlertEmail, newListingsDigestSubject, renderNewListingsDigestEmail } from "@/lib/new-listing-alert-email";

// Dec 25, 2026: admin-only test of the new-listing email. Sends the email
// for one live listing to support@durqo.com only (nobody else), so the
// owner can see exactly what buyers receive.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "no admin client" }, { status: 500 });
  // One id = the single-listing email; several ids (comma-separated, max 10)
  // = the several-listings email.
  const ids = (new URL(request.url).searchParams.get("listing") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (!ids.length || !ids.every((id) => /^[0-9a-f-]{36}$/i.test(id))) return NextResponse.json({ ok: false, error: "listing id needed" }, { status: 400 });
  if (ids.length > 1) {
    const list = await loadAlertListings(admin, ids);
    if (!list.length) return NextResponse.json({ ok: false, error: "no live listings found" }, { status: 404 });
    const { sent } = await sendEmail(ADMIN_EMAIL, `[Test] ${newListingsDigestSubject(list)}`, renderNewListingsDigestEmail(me.full_name || "there", list, unsubscribeUrl(me.id)));
    return NextResponse.json({ ok: sent, to: ADMIN_EMAIL, listings: list.map((x) => x.title) });
  }
  const [l] = await loadAlertListings(admin, ids);
  if (!l) return NextResponse.json({ ok: false, error: "listing not found or not live" }, { status: 404 });
  const msg = { buyerName: me.full_name || "there", ...l, unsubscribeUrl: unsubscribeUrl(me.id) };
  const { sent } = await sendEmail(ADMIN_EMAIL, `[Test] ${newListingAlertSubject(msg)}`, renderNewListingAlertEmail(msg));
  return NextResponse.json({ ok: sent, to: ADMIN_EMAIL, listing: l.title });
}
