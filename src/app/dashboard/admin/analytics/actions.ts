"use server";

import { revalidatePath } from "next/cache";
import { mayReceiveMarketing } from "@/lib/marketing-consent";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { latestListings, sendDailySummary, sendWinbackEmail } from "@/lib/analytics-emails";
import { logActivity } from "@/lib/admin-activity";

// Dec 20, 2026: Admin > Analytics actions.

export async function sendWinbackEmails(userIds: string[]) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { sent: 0, skipped: userIds.length };
  const ids = [...new Set(userIds)].slice(0, 200);
  const [{ data: profiles }, latest] = await Promise.all([admin.from("profiles").select("id, full_name, role, is_active, marketing_consent, listing_alerts_opt_out").in("id", ids), latestListings(admin)]);
  const P = new Map((profiles ?? []).map((p) => [p.id, p]));
  // Don't email the same person twice within 7 days.
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data: recent } = await admin.from("user_winback_emails").select("user_id").in("user_id", ids).gte("sent_at", weekAgo);
  const recentSet = new Set((recent ?? []).map((r) => r.user_id));
  let sent = 0;
  let skipped = 0;
  const names: string[] = [];
  for (const id of ids) {
    const p = P.get(id);
    // Step 1 (CASL): skip people who said no or unsubscribed.
    if (recentSet.has(id) || p?.role === "admin" || p?.is_active === false || !p || !mayReceiveMarketing(p)) {
      skipped++;
      continue;
    }
    const { data: u } = await admin.auth.admin.getUserById(id);
    const email = u?.user?.email;
    if (!email || !u?.user?.email_confirmed_at) {
      skipped++;
      continue;
    }
    const ok = await sendWinbackEmail(admin, { id, email, full_name: p?.full_name ?? null, role: p?.role ?? "buyer" }, latest).catch(() => false);
    if (ok) {
      sent++;
      names.push(p?.full_name?.trim() || email);
      await admin.from("user_winback_emails").insert({ user_id: id, sent_by: me.id });
    } else skipped++;
  }
  if (sent)
    await logActivity(admin, {
      kind: "winback_emails_sent",
      actorId: me.id,
      actorName: me.full_name,
      title: `"We miss you" email sent to ${sent} inactive user${sent === 1 ? "" : "s"}`,
      details: names.slice(0, 50).join(", ") + (names.length > 50 ? ` and ${names.length - 50} more` : ""),
      link: "/dashboard/admin/analytics",
    });
  revalidatePath("/dashboard/admin/analytics");
  return { sent, skipped };
}

export async function sendDailySummaryNow() {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { sent: false };
  return sendDailySummary(admin, { force: true });
}
