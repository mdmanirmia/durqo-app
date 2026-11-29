import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { countryName } from "@/lib/countries";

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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export async function sendOrderAlerts(admin: AdminClient) {
  const now = Date.now();
  const since = new Date(now - LOOKBACK_MS).toISOString();
  const unpaidBefore = now - UNPAID_AFTER_MS;

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, listing_id, buyer_id, seller_id, amount, status, payment_channel, sslcommerz_bdt_amount, created_at")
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
    const title = (l?.title as string | undefined)?.trim() || "Unknown listing";
    const listingUrl = l?.slug ? `https://www.durqo.com/listing/${l.slug}` : null;
    const person = (id: string, role: string) => {
      const p = profileById.get(id);
      const name = ((p?.full_name as string | null) ?? "").trim() || "No name";
      const country = countryName(p?.country as string | null) ?? "Country not set";
      return `<tr><td style="padding:4px 12px 4px 0;color:#64748b">${role}</td><td style="padding:4px 0"><strong>${esc(name)}</strong> &middot; ${esc(
        emails[id] ?? "no email"
      )} &middot; ${esc(country)}<br/><a href="https://www.durqo.com/dashboard/admin/users/${id}">Open profile in admin</a></td></tr>`;
    };
    const channel = CHANNEL_LABEL[o.payment_channel as string] ?? (o.payment_channel as string) ?? "Unknown";
    const amount = Number(o.amount);
    const bdt = o.sslcommerz_bdt_amount != null ? ` (৳${Math.round(Number(o.sslcommerz_bdt_amount)).toLocaleString("en-US")})` : "";
    const started = new Date(o.created_at as string).toUTCString();
    const headline =
      kind === "cancelled"
        ? "A buyer's payment was cancelled or failed"
        : "A buyer started checkout but hasn't paid (30+ minutes)";

    const html = `<p><strong>${headline}.</strong></p>
      <table style="border-collapse:collapse;font-size:14px">
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Listing</td><td style="padding:4px 0"><strong>${esc(title)}</strong>${
          listingUrl ? `<br/><a href="${listingUrl}">${listingUrl}</a>` : ""
        }</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Amount</td><td style="padding:4px 0">${usd(amount)}${bdt}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Payment method</td><td style="padding:4px 0">${esc(channel)}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Status</td><td style="padding:4px 0">${kind === "cancelled" ? "Payment cancelled" : "Awaiting payment"}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Checkout started</td><td style="padding:4px 0">${started}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Order</td><td style="padding:4px 0">#${(o.id as string).slice(0, 8).toUpperCase()}</td></tr>
        ${person(o.buyer_id as string, "Buyer")}
        ${person(o.seller_id as string, "Seller")}
      </table>
      <p><a href="https://www.durqo.com/dashboard/admin/orders">Open Orders in the admin dashboard</a></p>`;

    const { sent: ok } = await sendEmail(
      ADMIN_EMAIL,
      `${kind === "cancelled" ? "Payment cancelled" : "Unpaid checkout"} - ${title} (${usd(amount)})`,
      html
    );
    if (!ok) {
      // Release the claim so the next run retries.
      await admin.from("admin_order_alerts").delete().eq("order_id", o.id).eq("kind", kind);
      continue;
    }
    sent++;
  }
  return { sent };
}
