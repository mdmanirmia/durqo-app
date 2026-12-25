import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { loadAlertListings, unsubscribeUrl } from "@/lib/new-listing-alerts";
import { newListingAlertSubject, renderNewListingAlertEmail } from "@/lib/new-listing-alert-email";

// Dec 25, 2026: admin-only test of the new-listing email. Sends the email
// for one live listing to support@durqo.com only (nobody else), so the
// owner can see exactly what buyers receive.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "no admin client" }, { status: 500 });
  const id = new URL(request.url).searchParams.get("listing") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false, error: "listing id needed" }, { status: 400 });
  const [l] = await loadAlertListings(admin, [id]);
  if (!l) return NextResponse.json({ ok: false, error: "listing not found or not live" }, { status: 404 });
  const msg = { buyerName: me.full_name || "there", ...l, unsubscribeUrl: unsubscribeUrl(me.id) };
  const { sent } = await sendEmail(ADMIN_EMAIL, `[Test] ${newListingAlertSubject(msg)}`, renderNewListingAlertEmail(msg));
  return NextResponse.json({ ok: sent, to: ADMIN_EMAIL, listing: l.title });
}
