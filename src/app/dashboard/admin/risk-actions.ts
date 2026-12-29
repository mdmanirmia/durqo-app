"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";
import { getUserEmails } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";

// Dec 27, 2026 (found in the Durqo 2.0 test): the risk-check email tells the
// admin to "release the hold on the Risk & Disputes page", but there was no
// way to do it there. This releases one hold, with a written note.
// Holds the owner set by hand ("Owner hold ...") are never released here.
export async function releasePayoutHold(orderId: string, note: string) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "Backend isn't connected." };
  const why = note.trim().slice(0, 500);
  if (!why) return { ok: false as const, error: "Write what you checked before releasing." };

  const { data: order } = await admin
    .from("orders")
    .select("id, seller_id, amount, payout_hold_reason, listings(title)")
    .eq("id", orderId)
    .maybeSingle();
  if (!order?.payout_hold_reason) return { ok: false as const, error: "This order is not on hold." };
  if (String(order.payout_hold_reason).startsWith("Owner hold")) {
    return { ok: false as const, error: "This hold was set by the owner and can only be released with the owner's approval." };
  }

  const { error } = await admin
    .from("orders")
    .update({ payout_hold_reason: null, payout_hold_at: null })
    .eq("id", orderId)
    .not("payout_hold_reason", "is", null);
  if (error) return { ok: false as const, error: error.message };

  const l = (Array.isArray(order.listings) ? order.listings[0] : order.listings) as { title?: string } | null;
  const title = l?.title ?? "your sale";
  await logActivity(admin, {
    kind: "payout_hold_released",
    actorId: me.id,
    actorName: me.full_name,
    subjectType: "order",
    subjectId: orderId,
    subjectLabel: title,
    title: `Payout hold released: ${title}`,
    details: `Was held because: ${order.payout_hold_reason}\nAdmin note: ${why}`,
    link: "/dashboard/admin/risk",
  });

  try {
    const emails = await getUserEmails(admin, [order.seller_id as string]);
    const to = emails[order.seller_id as string];
    if (to) {
      await sendEmail(
        to,
        `Your payout for ${title} is ready`,
        `<p>Hi,</p><p>Durqo's team has finished the review of your sale <strong>${title}</strong>. The money is now in your available balance and you can request a withdrawal from your <a href="https://www.durqo.com/dashboard/seller/earnings">Earnings page</a>.</p><p>- The Durqo team</p>`
      );
    }
  } catch (err) {
    console.error("[risk] release email failed:", err);
  }

  revalidatePath("/dashboard/admin/risk");
  return { ok: true as const };
}
