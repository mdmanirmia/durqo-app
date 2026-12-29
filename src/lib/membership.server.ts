import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { membershipActive } from "@/lib/membership";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 20 (Dec 26, 2026): who has an active membership. Perks work for
// admin-granted test memberships even while the paid plan is switched off;
// nobody can buy one until the owner switches it on.
export async function activeMemberIds(admin: AdminClient, now = Date.now()): Promise<Set<string>> {
  const { data } = await admin.from("buyer_memberships").select("user_id, status, ends_at").eq("status", "active");
  return new Set((data ?? []).filter((r) => membershipActive(r as { status: string; ends_at: string | null }, now)).map((r) => r.user_id as string));
}

export async function isMember(admin: AdminClient, userId: string | null | undefined, now = Date.now()): Promise<boolean> {
  if (!userId) return false;
  const { data } = await admin.from("buyer_memberships").select("status, ends_at").eq("user_id", userId).maybeSingle();
  return membershipActive(data as { status: string; ends_at: string | null } | null, now);
}
