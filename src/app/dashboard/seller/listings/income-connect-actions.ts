"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/integrations/crypto";
import { isStripeRestrictedKey, isWooKeyPair, normaliseStoreUrl } from "@/lib/integrations/income-math";
import { syncIncomeConnection, type IncomeProvider } from "@/lib/integrations/income-sync.server";
import { TOKEN_PROVIDERS, isTokenProvider } from "@/lib/integrations/token-income";

// Step 13 (26 Dec 2026): seller connects an income source to a listing.
// Read-only keys only; encrypted before they are stored; never sent back to the browser.
async function ownListing(listingId: string) {
  const supabase = await createClient();
  if (!supabase) throw new Error("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please log in again.");
  const admin = createAdminClient();
  if (!admin) throw new Error("Not available right now.");
  const { data: listing } = await admin.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) throw new Error("Listing not found.");
  return { admin, user };
}

async function save(listingId: string, provider: IncomeProvider, creds: object, storeUrl: string | null) {
  const { admin, user } = await ownListing(listingId);
  const { data: before } = await admin.from("listing_income_connections").select("listing_id").eq("listing_id", listingId).eq("provider", provider).maybeSingle();
  const { error } = await admin.from("listing_income_connections").upsert(
    { listing_id: listingId, provider, seller_id: user.id, credentials_enc: encryptSecret(JSON.stringify(creds)), store_url: storeUrl, status: "active", error_message: null, connected_at: new Date().toISOString() },
    { onConflict: "listing_id,provider" }
  );
  if (error) throw new Error("Couldn't save the connection.");
  try {
    const r = await syncIncomeConnection(listingId, provider);
    revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
    return { ok: true as const, months: r.months.length, currency: r.currency };
  } catch (e) {
    // 1 Jan 2027: a first try with a wrong key leaves nothing behind, so the
    // seller just sees the reason and can paste the right key.
    if (!before) await admin.from("listing_income_connections").delete().eq("listing_id", listingId).eq("provider", provider);
    revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't read income." };
  }
}

export async function connectStripeIncome(listingId: string, key: string) {
  try {
    if (!isStripeRestrictedKey(key)) {
      return { ok: false as const, error: "Paste a restricted key (it starts with rk_live_). Never paste your secret key (sk_)." };
    }
    return await save(listingId, "stripe", { key: key.trim() }, null);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't connect." };
  }
}

export async function connectWooIncome(listingId: string, storeUrl: string, ck: string, cs: string) {
  try {
    const origin = normaliseStoreUrl(storeUrl);
    if (!origin) return { ok: false as const, error: "Enter the store address, starting with https://" };
    if (!isWooKeyPair(ck, cs)) return { ok: false as const, error: "Paste the Consumer key (ck_...) and Consumer secret (cs_...) of a Read key." };
    return await save(listingId, "woocommerce", { ck: ck.trim(), cs: cs.trim() }, origin);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't connect." };
  }
}

// 1 Jan 2027: Paddle, Lemon Squeezy, Gumroad and Envato - one pasted key each.
export async function connectTokenIncome(listingId: string, provider: string, token: string) {
  try {
    if (!isTokenProvider(provider)) return { ok: false as const, error: "This connection isn't available." };
    const t = token.trim();
    if (!TOKEN_PROVIDERS[provider].pattern.test(t)) return { ok: false as const, error: TOKEN_PROVIDERS[provider].formatError };
    return await save(listingId, provider, { key: t }, null);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't connect." };
  }
}

export async function disconnectIncome(listingId: string, provider: IncomeProvider) {
  try {
    const { admin } = await ownListing(listingId);
    // 28 Dec 2026: no revoke at Google. Analytics, YouTube, Search Console,
    // AdSense and AdMob share one Google sign-in, and revoking one token ends
    // them all for that account. The stored token is deleted here instead.
    await admin.from("listing_income_connections").delete().eq("listing_id", listingId).eq("provider", provider);
    revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't disconnect." };
  }
}
