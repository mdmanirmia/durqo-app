import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/integrations/crypto";
import { lastCompleteMonths, monthlyTotals } from "@/lib/integrations/income-math";
import { readStripeIncome, readWooIncome } from "@/lib/integrations/income-providers";

export type IncomeProvider = "stripe" | "woocommerce";
export const PROVIDER_LABEL: Record<IncomeProvider, string> = { stripe: "Stripe", woocommerce: "WooCommerce" };
const RENEW_WHEN_DAYS_LEFT = 20;

// Step 13 (26 Dec 2026): read 12 months of income from the seller's
// connected source, store it per month, and verify revenue automatically
// when the last 3 complete months show income. Runs on connect, on "Sync
// now" and daily (src/app/api/cron/sync/route.ts).
export async function syncIncomeConnection(listingId: string, provider: IncomeProvider) {
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend isn't connected yet.");
  const { data: conn } = await admin
    .from("listing_income_connections")
    .select("credentials_enc, store_url")
    .eq("listing_id", listingId)
    .eq("provider", provider)
    .maybeSingle();
  if (!conn) throw new Error("Not connected.");

  try {
    const creds = JSON.parse(decryptSecret(conn.credentials_enc as string)) as { key?: string; ck?: string; cs?: string };
    const { items, label } =
      provider === "stripe" ? await readStripeIncome(creds.key ?? "") : await readWooIncome(String(conn.store_url ?? ""), creds.ck ?? "", creds.cs ?? "");
    const { currency, months } = monthlyTotals(items);
    if (currency && months.length) {
      await admin.from("listing_connected_income").upsert(
        months.map((m) => ({ listing_id: listingId, provider, month: `${m.month}-01`, amount: m.amount, currency, orders: m.orders, synced_at: new Date().toISOString() })),
        { onConflict: "listing_id,provider,month" }
      );
    }
    await admin
      .from("listing_income_connections")
      .update({ status: "active", error_message: null, last_synced_at: new Date().toISOString(), currency, account_label: label })
      .eq("listing_id", listingId)
      .eq("provider", provider);

    // Revenue verified automatically: last 3 complete months all show income.
    const last3 = lastCompleteMonths(3);
    const byMonth = new Map(months.map((m) => [m.month, m.amount]));
    if (currency && last3.every((m) => (byMonth.get(m) ?? 0) > 0)) {
      await autoVerifyRevenue(listingId, provider, currency, last3, last3.map((m) => byMonth.get(m) ?? 0));
    }
    revalidatePath("/listing/[slug]", "page");
    return { currency, months };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed.";
    await admin.from("listing_income_connections").update({ status: "error", error_message: message }).eq("listing_id", listingId).eq("provider", provider);
    throw err;
  }
}

async function autoVerifyRevenue(listingId: string, provider: IncomeProvider, currency: string, months: string[], amounts: number[]) {
  const admin = createAdminClient();
  if (!admin) return;
  const method = provider === "stripe" ? "stripe_connected" : "woocommerce_connected";
  const { data: current } = await admin
    .from("listing_verifications")
    .select("verified_at")
    .eq("listing_id", listingId)
    .eq("check_type", "revenue")
    .eq("status", "verified")
    .eq("method", method)
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // 28 Dec 2026: checks no longer expire; a fresh row about every 20 days keeps "data up to" current.
  const age = current?.verified_at ? (Date.now() - new Date(current.verified_at as string).getTime()) / 86400000 : Infinity;
  if (age < RENEW_WHEN_DAYS_LEFT) return;
  const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
  const [y, m] = months[2].split("-").map(Number);
  const periodEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
  await admin.from("listing_verifications").insert({
    listing_id: listingId,
    check_type: "revenue",
    status: "verified",
    source_kind: "connected_source",
    provider,
    method,
    period_start: `${months[0]}-01`,
    period_end: periodEnd,
    public_summary: `Income read automatically from ${PROVIDER_LABEL[provider]}: about ${fmt.format(avg)} a month on average.`,
    expires_at: null,
  });
}
