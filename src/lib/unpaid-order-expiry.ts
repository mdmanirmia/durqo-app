import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// 31 Dec 2026 (owner: "3 din por"): an order that was never paid is closed
// automatically 3 days after checkout, so it doesn't sit in "Awaiting
// payment" for weeks. The buyer gets checkout reminders at about 1 hour and
// 24 hours before that (buyer-checkout-reminders.ts).
// Escrow.com orders get 10 days instead: the buyer pays Escrow.com by bank
// wire, which can take several working days to arrive.
// Only orders that are still unpaid (no paid_at, status requested or
// awaiting_payment) are touched, re-checked in the update itself so a
// payment that lands at the same moment always wins.
// Runs with the other order alerts every 10 minutes (/api/hooks/order-alerts).
const DAY = 24 * 60 * 60 * 1000;
export const UNPAID_EXPIRY_DAYS = 3;
export const UNPAID_EXPIRY_DAYS_ESCROW = 10;
const OPEN_UNPAID = ["requested", "awaiting_payment"];

export async function expireUnpaidOrders(admin: AdminClient): Promise<{ closed: number }> {
  const now = Date.now();
  const cutoff = new Date(now - UNPAID_EXPIRY_DAYS * DAY).toISOString();
  const escrowCutoff = new Date(now - UNPAID_EXPIRY_DAYS_ESCROW * DAY).toISOString();
  const { data: rows, error } = await admin
    .from("orders")
    .select("id, payment_channel, created_at")
    .in("status", OPEN_UNPAID)
    .is("paid_at", null)
    .lt("created_at", cutoff)
    .limit(200);
  if (error || !rows?.length) return { closed: 0 };
  const due = rows.filter((r) => r.payment_channel !== "escrow_com" || (r.created_at as string) < escrowCutoff).map((r) => r.id as string);
  if (!due.length) return { closed: 0 };
  const { data: closed } = await admin
    .from("orders")
    .update({ status: "cancelled", cancel_reason: "unpaid_expired" })
    .in("id", due)
    .in("status", OPEN_UNPAID)
    .is("paid_at", null)
    .select("id");
  return { closed: closed?.length ?? 0 };
}
