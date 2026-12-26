import "server-only";
import type Stripe from "stripe";
import type { createAdminClient } from "@/lib/supabase/admin";
import { splitFee, sslcommerzFee } from "@/lib/processor-fees";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

async function save(admin: AdminClient, parts: Map<string, number>, currency: string) {
  const at = new Date().toISOString();
  for (const [id, fee] of parts) {
    await admin.from("orders").update({ processor_fee: fee, processor_fee_currency: currency, processor_fee_recorded_at: at }).eq("id", id);
  }
}

// Stripe: the real fee is on the charge's balance transaction (in the
// account's settlement currency). Best-effort: never blocks the webhook.
export async function recordStripeFee(admin: AdminClient, stripe: Stripe, paymentIntentId: string | null, orderIds: string[]) {
  try {
    if (!paymentIntentId || !orderIds.length) return;
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
    const charge = pi.latest_charge as Stripe.Charge | null;
    const bt = charge?.balance_transaction as Stripe.BalanceTransaction | null;
    if (!bt || typeof bt !== "object") return;
    const { data: orders } = await admin.from("orders").select("id, amount").in("id", orderIds);
    const parts = splitFee(bt.fee / 100, (orders ?? []).map((o) => ({ id: o.id as string, amount: Number(o.amount) })));
    await save(admin, parts, bt.currency.toUpperCase());
  } catch (err) {
    console.error("[processor-fees] stripe fee not recorded:", err);
  }
}

// SSLCommerz: fee = amount paid - store_amount, in BDT.
export async function recordSslcommerzFee(admin: AdminClient, raw: Record<string, unknown>, orders: { id: string; sslcommerz_bdt_amount: unknown }[]) {
  try {
    const fee = sslcommerzFee(raw.amount, raw.store_amount);
    if (fee == null || !orders.length) return;
    const parts = splitFee(fee, orders.map((o) => ({ id: o.id, amount: Number(o.sslcommerz_bdt_amount ?? 0) })));
    await save(admin, parts, String(raw.currency ?? "BDT").toUpperCase());
  } catch (err) {
    console.error("[processor-fees] sslcommerz fee not recorded:", err);
  }
}
