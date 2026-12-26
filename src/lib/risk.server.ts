import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { assessOrderRisk } from "@/lib/risk";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 10 (26 Dec 2026): run the risk rules on orders that were just paid.
// Records the result (durqo_events: risk_assessed) and, when the score is
// high, puts the order on payout hold with the reasons and emails the admin.
// Never throws: a failed check must not break the payment webhook.
export async function assessPaidOrders(admin: AdminClient, orderIds: string[], opts: { paymentFlaggedRisky?: boolean } = {}) {
  try {
    if (!orderIds.length) return;
    const { data: orders } = await admin
      .from("orders")
      .select("id, buyer_id, seller_id, listing_id, amount, payout_hold_reason, listings(title, status, created_at)")
      .in("id", orderIds);
    for (const o of orders ?? []) {
      const [{ data: buyerAuth }, { data: seller }, { count: recent }, { data: published }] = await Promise.all([
        admin.auth.admin.getUserById(o.buyer_id as string),
        admin.from("profiles").select("is_verified, payout_verified").eq("id", o.seller_id).maybeSingle(),
        admin
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("buyer_id", o.buyer_id)
          .gte("created_at", new Date(Date.now() - 86400000).toISOString()),
        admin
          .from("durqo_events")
          .select("occurred_at")
          .eq("listing_id", o.listing_id)
          .eq("event", "listing_published")
          .order("occurred_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const u = buyerAuth?.user;
      const listing = (Array.isArray(o.listings) ? o.listings[0] : o.listings) as { title?: string; created_at?: string } | null;
      const liveSince = (published?.occurred_at as string | undefined) ?? listing?.created_at ?? null;
      const r = assessOrderRisk({
        buyerAccountAgeHours: u?.created_at ? (Date.now() - new Date(u.created_at).getTime()) / 3600000 : null,
        buyerEmailConfirmed: !!u?.email_confirmed_at,
        buyerOrdersLast24h: recent ?? 0,
        amountUsd: Number(o.amount ?? 0),
        sellerIdVerified: !!(seller?.is_verified || seller?.payout_verified),
        listingLiveDays: liveSince ? (Date.now() - new Date(liveSince).getTime()) / 86400000 : null,
        paymentFlaggedRisky: !!opts.paymentFlaggedRisky,
        buyerIsSeller: o.buyer_id === o.seller_id,
      });
      await admin.from("durqo_events").insert({
        event: "risk_assessed",
        actor_id: o.buyer_id,
        listing_id: o.listing_id,
        order_id: o.id,
        amount: o.amount,
        data: { score: r.score, reasons: r.reasons, hold: r.hold },
      });
      if (r.hold && !o.payout_hold_reason) {
        await admin
          .from("orders")
          .update({ payout_hold_reason: `Automatic risk check: ${r.reasons.join("; ")}. Release after an admin review.`, payout_hold_at: new Date().toISOString() })
          .eq("id", o.id)
          .is("payout_hold_reason", null);
        await sendEmail(
          ADMIN_EMAIL,
          `Payout on hold for review: ${listing?.title ?? "an order"}`,
          `<p>An order was paid and put on payout hold by the automatic risk check (score ${r.score}).</p>
           <ul>${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
           <p>The buyer's money stays with Durqo. Review it on the <a href="https://www.durqo.com/dashboard/admin/risk">Risk &amp; Disputes</a> page and release the hold when you're satisfied.</p>`
        );
      }
    }
  } catch (err) {
    console.warn("[risk] assessPaidOrders failed:", err);
  }
}
