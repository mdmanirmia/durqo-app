// Dec 17, 2026 ("notification ki ki kora hoiche oi gulo likha thakbe jeno
// ami pore bujte pari"): a written history of what was done and by whom
// (admin_activity, migration 078). Shown in the admin bell's History tab
// and on /dashboard/admin/activity. Logging is best-effort: it never
// blocks or fails the action it describes.

import { createAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof createAdminClient>>;

export type ActivityKind =
  | "listing_published"
  | "listing_unpublished"
  | "listing_archived"
  | "listing_rejected"
  | "listing_status_changed"
  | "action_required_sent"
  | "action_required_paused"
  | "action_required_follow_up"
  | "action_required_resolved"
  | "action_required_seller_done"
  | "verification_submitted"
  | "verification_name_corrected"
  | "verification_approved"
  | "verification_rejected"
  | "payout_access_granted"
  | "payout_access_removed"
  | "legal_name_changed_by_admin"
  | "legal_name_changed_by_seller"
  | "withdrawal_status_changed"
  | "winback_emails_sent"
  | "listing_check_verified"
  | "listing_check_ended"
  | "listing_revenue_status_set"
  | "listing_proof_requested"
  | "order_refunded"
  | "payout_hold_released"
  | "passport_hidden"
  | "passport_shown";

export interface ActivityEntry {
  kind: ActivityKind;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: "admin" | "seller" | "buyer" | "system";
  subjectType?: "listing" | "user" | "withdrawal" | "order";
  subjectId?: string | null;
  subjectLabel?: string | null;
  title: string;
  details?: string;
  link?: string | null;
}

export async function logActivity(admin: AdminDb | null, e: ActivityEntry) {
  try {
    const db = admin ?? createAdminClient();
    if (!db) return;
    await db.from("admin_activity").insert({
      kind: e.kind,
      actor_id: e.actorId ?? null,
      actor_name: e.actorName ?? null,
      actor_role: e.actorRole ?? "admin",
      subject_type: e.subjectType ?? null,
      subject_id: e.subjectId ?? null,
      subject_label: e.subjectLabel ?? null,
      title: e.title.slice(0, 300),
      details: (e.details ?? "").slice(0, 4000),
      link: e.link ?? null,
    });
  } catch (err) {
    console.error("[admin-activity] log failed:", err);
  }
}

export interface ActivityRow {
  id: string;
  createdAt: string;
  actorName: string | null;
  actorRole: string;
  kind: string;
  title: string;
  details: string;
  link: string | null;
}

export async function listActivity(admin: AdminDb, limit = 50): Promise<ActivityRow[]> {
  const { data } = await admin
    .from("admin_activity")
    .select("id, created_at, actor_name, actor_role, kind, title, details, link")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({
    id: r.id as string,
    createdAt: r.created_at as string,
    actorName: (r.actor_name as string | null) ?? null,
    actorRole: (r.actor_role as string) ?? "admin",
    kind: r.kind as string,
    title: r.title as string,
    details: (r.details as string | null) ?? "",
    link: (r.link as string | null) ?? null,
  }));
}

export const bullet = (items: string[]) => items.filter(Boolean).map((i) => `• ${i}`).join("\n");
