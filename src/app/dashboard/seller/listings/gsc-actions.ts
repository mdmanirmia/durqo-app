"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revokeToken } from "@/lib/google-analytics";
import { syncGscConnection, type GscTotals } from "@/lib/integrations/google-extra.server";

// 28 Dec 2026 (owner): Search Console connected by the seller (read-only).
// Tokens never leave the server; the browser only sees the site and numbers.

export type GscState = {
  connected: boolean;
  status: string | null;
  error: string | null;
  siteUrl: string | null;
  siteMatches: boolean | null;
  sites: string[];
  totals: GscTotals | null;
  lastSynced: string | null;
};

async function own(listingId: string) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) throw new Error("Not available right now.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please log in again.");
  const { data: l } = await admin.from("listings").select("id, seller_id").eq("id", listingId).maybeSingle();
  if (!l || l.seller_id !== user.id) throw new Error("Listing not found.");
  return admin;
}

export async function getGscState(listingId: string): Promise<GscState> {
  const empty: GscState = { connected: false, status: null, error: null, siteUrl: null, siteMatches: null, sites: [], totals: null, lastSynced: null };
  try {
    const admin = await own(listingId);
    const { data: c } = await admin
      .from("listing_gsc_connections")
      .select("status, error_message, site_url, site_matches, sites, totals, last_synced_at")
      .eq("listing_id", listingId)
      .maybeSingle();
    if (!c) return empty;
    return {
      connected: true,
      status: c.status as string,
      error: (c.error_message as string | null) ?? null,
      siteUrl: (c.site_url as string | null) ?? null,
      siteMatches: (c.site_matches as boolean | null) ?? null,
      sites: ((c.sites as { siteUrl: string; permissionLevel: string }[] | null) ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl),
      totals: (c.totals as GscTotals | null) ?? null,
      lastSynced: (c.last_synced_at as string | null) ?? null,
    };
  } catch {
    return empty;
  }
}

export async function chooseGscSite(listingId: string, siteUrl: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const admin = await own(listingId);
    const { data: c } = await admin.from("listing_gsc_connections").select("sites").eq("listing_id", listingId).maybeSingle();
    const sites = (c?.sites as { siteUrl: string }[] | null) ?? [];
    if (!sites.some((s) => s.siteUrl === siteUrl)) return { ok: false, error: "That site isn't in your Search Console." };
    await admin.from("listing_gsc_connections").update({ site_url: siteUrl }).eq("listing_id", listingId);
    await syncGscConnection(listingId);
    revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't read Search Console." };
  }
}

export async function refreshGsc(listingId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await own(listingId);
    await syncGscConnection(listingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't read Search Console." };
  }
}

export async function disconnectGsc(listingId: string): Promise<{ ok: boolean }> {
  try {
    const admin = await own(listingId);
    const { data: c } = await admin.from("listing_gsc_connections").select("refresh_token").eq("listing_id", listingId).maybeSingle();
    if (c?.refresh_token) await revokeToken(c.refresh_token as string);
    await admin.from("listing_gsc_connections").delete().eq("listing_id", listingId);
    revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
