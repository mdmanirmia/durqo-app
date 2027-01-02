import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/integrations/crypto";
import { writeConnectedIncomeToListing } from "@/lib/data/listing-connections.server";
import { lastCompleteMonths, monthlyTotals } from "@/lib/integrations/income-math";
import { readEnvatoIncome, readGumroadIncome, readLemonSqueezyIncome, readPaddleIncome, readStripeIncome, readWooIncome } from "@/lib/integrations/income-providers";
import { freshAccessToken, readAdmobIncome, readAdsenseIncome } from "@/lib/integrations/google-extra.server";
import { notifyCheckVerified } from "@/lib/verification-notify.server";

// 28 Dec 2026: Google AdSense and AdMob joined (signed in with Google, read-only).
// 1 Jan 2027: Paddle, Lemon Squeezy, Gumroad and Envato joined (one pasted key each).
export type IncomeProvider = "stripe" | "woocommerce" | "adsense" | "admob" | "paddle" | "lemonsqueezy" | "gumroad" | "envato";
export const PROVIDER_LABEL: Record<IncomeProvider, string> = {
  stripe: "Stripe",
  woocommerce: "WooCommerce",
  adsense: "Google AdSense",
  admob: "AdMob",
  paddle: "Paddle",
  lemonsqueezy: "Lemon Squeezy",
  gumroad: "Gumroad",
  envato: "Envato",
};
const METHOD: Record<IncomeProvider, string> = {
  stripe: "stripe_connected",
  woocommerce: "woocommerce_connected",
  adsense: "adsense_connected",
  admob: "admob_connected",
  paddle: "paddle_connected",
  lemonsqueezy: "lemonsqueezy_connected",
  gumroad: "gumroad_connected",
  envato: "envato_connected",
};
const RENEW_WHEN_DAYS_LEFT = 20;

// Step 13 (26 Dec 2026): read 12 months of income from the seller's
// connected source, store it per month, and verify revenue automatically
// as soon as the account shows income (28 Dec 2026). Runs on connect, on "Sync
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
    const creds = JSON.parse(decryptSecret(conn.credentials_enc as string)) as { key?: string; ck?: string; cs?: string; refresh_token?: string };
    let currency: string | null;
    let months: { month: string; amount: number; orders: number }[];
    let label: string | null;
    if (provider === "adsense" || provider === "admob") {
      const { accessToken } = await freshAccessToken(creds.refresh_token ?? "");
      const r = provider === "adsense" ? await readAdsenseIncome(accessToken) : await readAdmobIncome(accessToken);
      ({ currency, months, label } = r);
    } else {
      const k = creds.key ?? "";
      const read =
        provider === "stripe"
          ? await readStripeIncome(k)
          : provider === "paddle"
            ? await readPaddleIncome(k)
            : provider === "lemonsqueezy"
              ? await readLemonSqueezyIncome(k)
              : provider === "gumroad"
                ? await readGumroadIncome(k)
                : provider === "envato"
                  ? await readEnvatoIncome(k)
                  : await readWooIncome(String(conn.store_url ?? ""), creds.ck ?? "", creds.cs ?? "");
      ({ currency, months } = monthlyTotals(read.items));
      label = read.label;
    }
    if (currency && months.length) {
      await admin.from("listing_connected_income").upsert(
        months.map((m) => ({ listing_id: listingId, provider, month: `${m.month}-01`, amount: m.amount, currency, orders: m.orders, synced_at: new Date().toISOString() })),
        { onConflict: "listing_id,provider,month" }
      );
    }
    await admin
      .from("listing_income_connections")
      .update({ status: "active", error_message: null, last_synced_at: new Date().toISOString(), currency, account_label: label, broken_notified_at: null })
      .eq("listing_id", listingId)
      .eq("provider", provider);

    // 28 Dec 2026 (owner: "3 month lagbe na"): revenue is verified automatically
    // as soon as the connected account shows any income in the last 12
    // complete months or so far this month.
    const last12 = lastCompleteMonths(12);
    const thisMonth = new Date().toISOString().slice(0, 7);
    const byMonth = new Map(months.map((m) => [m.month, m.amount]));
    if (currency && [...last12, thisMonth].some((m) => (byMonth.get(m) ?? 0) > 0)) {
      await autoVerifyRevenue(listingId, provider, currency, last12, last12.map((m) => byMonth.get(m) ?? 0));
    }
    // 28 Dec 2026 (owner): connected income replaces the typed Proof of Revenue months.
    await writeConnectedIncomeToListing(listingId).catch(() => false);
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
  const method = METHOD[provider];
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
  const periodEnd = new Date().toISOString().slice(0, 10); // read up to today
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
    public_summary: `Income read automatically from ${PROVIDER_LABEL[provider]}: about ${fmt.format(avg)} a month on average over the last 12 months.`,
    expires_at: null,
  });
  await notifyCheckVerified(listingId, "revenue", method, true);
}
