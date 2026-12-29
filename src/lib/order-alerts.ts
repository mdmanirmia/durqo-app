import { cancelReasonLabel, PAYMENT_ERROR_LABEL } from "@/lib/cancel-reasons";
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { countryName } from "@/lib/countries";
import { orderAlertSubject, renderOrderAlertEmail, type OrderAlertEmail, type OrderAlertKind, type OrderAlertPerson } from "@/lib/order-alert-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Nov 28, 2026 ("jokhon keu kono site buy korte jabe but kinbena, awaiting
// payment or payment cancel korbe oi gulo notification support@durqo.com e
// email kore diba, buyer seller details, kon site er jonno, kon payment
// methods etc"): one admin email per unfinished checkout.
//   - "unpaid": an order still awaiting payment 30 minutes after it was
//     created (the buyer started checkout but hasn't paid).
//   - "cancelled": an order whose payment was cancelled or failed.
// Run every 10 minutes by the durqo-order-alerts pg_cron job (migration
// 069) through /api/hooks/order-alerts. admin_order_alerts records what was
// sent, so each order produces at most one email of each kind. Only orders
// from the last 7 days are looked at; everything older was marked as
// already sent when this went live.
const UNPAID_AFTER_MS = 30 * 60 * 1000;
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

const CHANNEL_LABEL: Record<string, string> = {
  stripe: "Card (Stripe)",
  bangladesh_gateway: "Pay in BDT (SSLCommerz: bKash / Nagad / Rocket / Card / Bank)",
  sslcommerz: "Pay in BDT (SSLCommerz)",
  escrow_com: "Escrow.com",
  durqo_platform: "Pay Later (Durqo)",
};


export async function sendOrderAlerts(admin: AdminClient) {
  const now = Date.now();
  const since = new Date(now - LOOKBACK_MS).toISOString();
  const unpaidBefore = now - UNPAID_AFTER_MS;

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, listing_id, buyer_id, seller_id, amount, status, payment_channel, sslcommerz_bdt_amount, created_at, cancel_reason, last_payment_error")
    .in("status", ["awaiting_payment", "cancelled"])
    .gte("created_at", since);
  if (error || !orders?.length) return { sent: 0, error: error?.message };

  const candidates = orders
    .map((o) => ({ o, kind: o.status === "cancelled" ? "cancelled" : "unpaid" }))
    .filter(({ o, kind }) => kind === "cancelled" || new Date(o.created_at as string).getTime() <= unpaidBefore);
  if (!candidates.length) return { sent: 0 };

  const { data: done } = await admin
    .from("admin_order_alerts")
    .select("order_id, kind")
    .in("order_id", candidates.map((c) => c.o.id as string));
  const sentKeys = new Set((done ?? []).map((d) => `${d.order_id}:${d.kind}`));
  const due = candidates.filter((c) => !sentKeys.has(`${c.o.id}:${c.kind}`));
  if (!due.length) return { sent: 0 };

  const listingIds = [...new Set(due.map((c) => c.o.listing_id as string))];
  const userIds = [...new Set(due.flatMap((c) => [c.o.buyer_id as string, c.o.seller_id as string]))];
  const [{ data: listings }, { data: profiles }, emails] = await Promise.all([
    admin.from("listings").select("id, title, slug, price").in("id", listingIds),
    admin.from("profiles").select("id, full_name, country").in("id", userIds),
    getUserEmails(admin, userIds),
  ]);
  const listingById = new Map((listings ?? []).map((l) => [l.id as string, l]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  let sent = 0;
  for (const { o, kind } of due) {
    // Claim first so a parallel run can't send the same alert twice.
    const { error: claimError } = await admin.from("admin_order_alerts").insert({ order_id: o.id, kind });
    if (claimError) continue;

    const l = listingById.get(o.listing_id as string);
    const person = (id: string): OrderAlertPerson => {
      const p = profileById.get(id);
      return {
        id,
        name: ((p?.full_name as string | null) ?? "").trim() || "No name",
        email: emails[id] ?? null,
        country: countryName(p?.country as string | null) ?? null,
      };
    };
    const alert: OrderAlertEmail = {
      kind: kind as OrderAlertKind,
      orderId: o.id as string,
      listingTitle: (l?.title as string | undefined)?.trim() || "Unknown listing",
      listingUrl: l?.slug ? `https://www.durqo.com/listing/${l.slug}` : null,
      amountUsd: Number(o.amount),
      amountBdt: o.sslcommerz_bdt_amount != null ? Number(o.sslcommerz_bdt_amount) : null,
      paymentMethod: CHANNEL_LABEL[o.payment_channel as string] ?? (o.payment_channel as string) ?? "Unknown",
      reason:
        kind === "cancelled"
          ? cancelReasonLabel(o.cancel_reason as string | null)
          : o.last_payment_error
            ? PAYMENT_ERROR_LABEL[o.last_payment_error as string] ?? null
            : null,
      startedAt: o.created_at as string,
      buyer: person(o.buyer_id as string),
      seller: person(o.seller_id as string),
    };

    const { sent: ok } = await sendEmail(ADMIN_EMAIL, orderAlertSubject(alert), renderOrderAlertEmail(alert));
    if (!ok) {
      // Release the claim so the next run retries.
      await admin.from("admin_order_alerts").delete().eq("order_id", o.id).eq("kind", kind);
      continue;
    }
    sent++;
  }
  return { sent };
}
