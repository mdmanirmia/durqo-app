"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

// Step 22 (Dec 26, 2026): leave a sale out of valuations (for example a
// test or a related-party sale), or count it again. Always with a reason.
export async function setSaleExcluded(orderId: string, excluded: boolean, reason: string) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "Backend isn't connected." };
  const why = reason.trim().slice(0, 300);
  if (excluded && !why) return { ok: false as const, error: "Say why this sale is left out." };
  const { error } = await admin.from("sale_records").update({ excluded, excluded_reason: excluded ? why : null }).eq("order_id", orderId);
  if (error) return { ok: false as const, error: error.message };
  await admin.from("durqo_events").insert({ event: excluded ? "sale_excluded" : "sale_included", actor_id: me.id, order_id: orderId, data: { reason: why || null } });
  revalidatePath("/dashboard/admin/valuation-leads");
  return { ok: true as const };
}
