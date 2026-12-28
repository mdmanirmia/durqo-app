import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gscSiteMatches } from "@/lib/google-extra-connect";

// 28 Dec 2026 (owner: "connected hole image ar loom deyar dorkar nei"):
// which numbers of a listing are read from a working connection, so forms
// don't ask for screenshots or a Loom for them.
export type ListingConnections = {
  /** e.g. "YouTube Analytics + Stripe"; null when income isn't connected. */
  income: string | null;
  ga: boolean;
  gsc: boolean;
  /** YouTube channel connected (views read daily). */
  youtube: boolean;
};

const NAME: Record<string, string> = { stripe: "Stripe", woocommerce: "WooCommerce", adsense: "Google AdSense", admob: "AdMob" };

export async function loadListingConnections(listingId: string): Promise<ListingConnections> {
  const admin = createAdminClient();
  if (!admin) return { income: null, ga: false, gsc: false, youtube: false };
  const [{ data: l }, { data: yt }, { data: inc }, { data: incRows }, { data: ga }, { data: gsc }] = await Promise.all([
    admin.from("listings").select("business_url").eq("id", listingId).maybeSingle(),
    admin.from("listing_youtube_connections").select("status, monetary_access, totals").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_income_connections").select("provider").eq("listing_id", listingId).eq("status", "active"),
    admin.from("listing_connected_income").select("provider, currency").eq("listing_id", listingId),
    admin.from("listing_ga_connections").select("status, ga_property_id").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_gsc_connections").select("status, site_url").eq("listing_id", listingId).maybeSingle(),
  ]);
  const sources: string[] = [];
  const ytRev = yt?.status === "active" && yt.monetary_access && (yt.totals as { revenueByMonth?: unknown } | null)?.revenueByMonth;
  if (ytRev) sources.push("YouTube Analytics");
  for (const c of inc ?? []) {
    if ((incRows ?? []).some((r) => r.provider === c.provider && String(r.currency).toUpperCase() === "USD")) sources.push(NAME[c.provider as string] ?? String(c.provider));
  }
  return {
    income: sources.length ? sources.join(" + ") : null,
    ga: ga?.status === "active" && !!ga.ga_property_id,
    gsc: gsc?.status === "active" && !!gsc.site_url && gscSiteMatches(gsc.site_url as string, (l?.business_url as string | null) ?? null),
    youtube: yt?.status === "active",
  };
}

/** Income per "YYYY-MM" read from the listing's working connections, US dollars. */
export async function connectedIncomeByMonth(listingId: string): Promise<Map<string, number> | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const [{ data: yt }, { data: inc }, { data: rows }] = await Promise.all([
    admin.from("listing_youtube_connections").select("status, monetary_access, totals").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_income_connections").select("provider").eq("listing_id", listingId).eq("status", "active"),
    admin.from("listing_connected_income").select("provider, month, amount, currency").eq("listing_id", listingId),
  ]);
  const out = new Map<string, number>();
  let any = false;
  const ytRev = yt?.status === "active" && yt.monetary_access ? (yt.totals as { revenueByMonth?: Record<string, number> | null } | null)?.revenueByMonth : null;
  if (ytRev) {
    any = true;
    for (const [m, v] of Object.entries(ytRev)) out.set(m, (out.get(m) ?? 0) + Number(v));
  }
  const active = new Set((inc ?? []).map((c) => c.provider as string));
  for (const r of rows ?? []) {
    if (!active.has(r.provider as string) || String(r.currency).toUpperCase() !== "USD") continue;
    any = true;
    const m = String(r.month).slice(0, 7);
    out.set(m, (out.get(m) ?? 0) + Number(r.amount));
  }
  return any ? out : null;
}

/** 28 Dec 2026 (owner): while income is connected, the listing's Proof of
 *  Revenue months are the connected numbers (last 12 complete months; a month
 *  the accounts report nothing for is $0). Replaces what was typed by hand.
 *  Runs after every successful read (connect, refresh, daily sync). */
export async function writeConnectedIncomeToListing(listingId: string, now: Date = new Date()): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const byMonth = await connectedIncomeByMonth(listingId);
  if (!byMonth) return false;
  const months: string[] = [];
  for (let k = 12; k >= 1; k--) months.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)).toISOString().slice(0, 10));
  const { data: existing } = await admin.from("listing_monthly_stats").select("id, month").eq("listing_id", listingId).in("month", months);
  const idByMonth = new Map((existing ?? []).map((r) => [String(r.month).slice(0, 10), r.id as string]));
  for (const m of months) {
    const income = Math.round((byMonth.get(m.slice(0, 7)) ?? 0) * 100) / 100;
    const id = idByMonth.get(m);
    if (id) await admin.from("listing_monthly_stats").update({ income }).eq("id", id);
    else await admin.from("listing_monthly_stats").insert({ listing_id: listingId, month: m, income });
  }
  // Income in any of these months, or so far this month, ends pre-revenue.
  const earned = [...byMonth.entries()].filter(([, v]) => v > 0);
  if (earned.length) {
    const [m, v] = earned[earned.length - 1];
    await endPreRevenueIfEarning(listingId, "connected", `connected account shows $${Math.round(v * 100) / 100} in ${m}`);
  }
  return true;
}

/** 28 Dec 2026 (owner: "pre revenue site jodi income shuru kore"): a listing
 *  Durqo marked pre-revenue that starts earning leaves pre-revenue by itself:
 *  its revenue status goes back to automatic (earning, from the numbers), the
 *  "Pre-revenue" note disappears, and Durqo is told so the revenue can be
 *  checked (connected income is verified automatically when the last 3
 *  complete months show income). */
export async function endPreRevenueIfEarning(listingId: string, source: "connected" | "seller", detail: string) {
  const admin = createAdminClient();
  if (!admin) return false;
  const { data: l } = await admin.from("listings").select("id, title, seller_id, revenue_status").eq("id", listingId).maybeSingle();
  if (!l || l.revenue_status !== "pre_revenue") return false;
  await admin
    .from("listings")
    .update({ revenue_status: null, revenue_status_set_at: new Date().toISOString(), revenue_status_set_by: null })
    .eq("id", listingId)
    .eq("revenue_status", "pre_revenue");
  const { logActivity } = await import("@/lib/admin-activity");
  await logActivity(admin, {
    kind: "listing_revenue_status_set",
    actorRole: source === "connected" ? "system" : "seller",
    actorId: source === "seller" ? (l.seller_id as string) : null,
    subjectType: "listing",
    subjectId: listingId,
    subjectLabel: (l.title as string) ?? null,
    title: "Pre-revenue ended: the business started earning",
    details: detail,
    link: `/dashboard/admin/listings/${listingId}/edit#verification`,
  });
  await admin.from("durqo_events").insert({ event: "listing_income_started", actor_id: l.seller_id, listing_id: listingId, data: { source, detail } });
  try {
    const { sendEmail, ADMIN_EMAIL } = await import("@/lib/email");
    const { esc } = await import("@/lib/listing-action-email");
    await sendEmail(
      ADMIN_EMAIL,
      `Income started: ${l.title || "a listing"} is no longer pre-revenue`,
      `<p><b>${esc((l.title as string) || "A listing")}</b> was marked pre-revenue and now shows income (${esc(detail)}).</p>
       <p>Its revenue status went back to automatic. ${
         source === "connected"
           ? "The income is read from a connected account; revenue is verified automatically once the last 3 complete months show income."
           : "The seller typed the income: check it (connect, screenshots, Loom or a live call) before verifying revenue."
       }</p>
       <p><a href="https://www.durqo.com/dashboard/admin/listings/${listingId}/edit#verification">Open the listing</a></p>`
    );
  } catch {
    // the status change and activity record stand even if the email fails
  }
  return true;
}
