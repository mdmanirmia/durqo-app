"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CHECKLIST } from "@/lib/certificate";

// Step 18 (26 Dec 2026): each side ticks its own after-sale steps.
export async function toggleSaleChecklist(orderId: string, item: string, done: boolean) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { ok: false, error: "Not available right now." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };
  const { data: o } = await admin.from("orders").select("buyer_id, seller_id, status").eq("id", orderId).maybeSingle();
  if (!o || o.status !== "completed") return { ok: false, error: "This sale isn't complete yet." };
  const side = o.buyer_id === user.id ? "buyer" : o.seller_id === user.id ? "seller" : null;
  if (!side || !CHECKLIST[side].some((c) => c.id === item)) return { ok: false, error: "Not found." };
  if (done) await admin.from("sale_checklist").upsert({ order_id: orderId, user_id: user.id, item }, { onConflict: "order_id,user_id,item" });
  else await admin.from("sale_checklist").delete().eq("order_id", orderId).eq("user_id", user.id).eq("item", item);
  revalidatePath(`/dashboard/transfer/${orderId}`);
  return { ok: true };
}
