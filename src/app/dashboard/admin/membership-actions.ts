"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { listAllAuthUsers } from "@/lib/notifications";

// Step 20 (Dec 26, 2026): an admin can give or remove a test membership.
// No payment is involved; the paid plan stays switched off for buyers.
export async function grantMembership(email: string, days: number, note: string) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "Backend isn't connected." };
  const e = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e)) return { ok: false as const, error: "Enter the person's email." };
  if (!Number.isInteger(days) || days < 1 || days > 366) return { ok: false as const, error: "Days must be between 1 and 366." };
  const user = (await listAllAuthUsers(admin)).find((u) => u.email?.toLowerCase() === e);
  if (!user) return { ok: false as const, error: "No Durqo account with that email." };
  const now = new Date();
  const { error } = await admin.from("buyer_memberships").upsert({
    user_id: user.id,
    plan: "plus",
    status: "active",
    source: "admin_grant",
    started_at: now.toISOString(),
    ends_at: new Date(now.getTime() + days * 86_400_000).toISOString(),
    granted_by: me.id,
    note: note.trim().slice(0, 300) || null,
    updated_at: now.toISOString(),
  });
  if (error) return { ok: false as const, error: error.message };
  await admin.from("durqo_events").insert({ event: "membership_granted", actor_id: me.id, data: { user_id: user.id, days } });
  revalidatePath("/dashboard/admin/membership");
  return { ok: true as const };
}

export async function endMembership(userId: string) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "Backend isn't connected." };
  const { error } = await admin.from("buyer_memberships").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("user_id", userId);
  if (error) return { ok: false as const, error: error.message };
  await admin.from("durqo_events").insert({ event: "membership_ended", actor_id: me.id, data: { user_id: userId } });
  revalidatePath("/dashboard/admin/membership");
  return { ok: true as const };
}
