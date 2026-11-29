import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendOrderAlerts } from "@/lib/order-alerts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Hit every 10 minutes by the Supabase pg_cron job from migration 069.
// No secret needed: it only sends alerts that are actually due, each at
// most once (admin_order_alerts), so an extra call does nothing.
export async function POST() {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false });
  try {
    await sendOrderAlerts(admin);
  } catch (err) {
    console.error("[hooks/order-alerts] failed:", err);
  }
  return NextResponse.json({ ok: true });
}
