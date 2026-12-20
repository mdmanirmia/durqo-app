import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendDailySummary } from "@/lib/analytics-emails";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Dec 20, 2026: hit every hour (at :35) by the pg_cron job from
// migrations 082/083; it sends only in the 8am hour, Newfoundland time. No secret needed: it sends yesterday's summary to the
// admin address at most once (analytics_daily_summaries).
export async function POST() {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false });
  try {
    const r = await sendDailySummary(admin);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    console.error("[hooks/daily-summary] failed:", err);
    return NextResponse.json({ ok: false });
  }
}
