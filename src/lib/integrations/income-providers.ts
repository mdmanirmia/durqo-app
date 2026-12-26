import "server-only";
import { normaliseStoreUrl, type IncomeItem } from "@/lib/integrations/income-math";

// Step 13: read the last 12 months of income straight from where the money
// arrives. Read-only credentials only; nothing is ever changed in the
// seller's account.

const SINCE = () => Math.floor(Date.now() / 1000) - 400 * 86400;

/** Stripe: successful charges minus refunds, read with a restricted (read-only) key. */
export async function readStripeIncome(key: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const items: IncomeItem[] = [];
  let after: string | null = null;
  for (let page = 0; page < 60; page++) {
    const qs = new URLSearchParams({ limit: "100", "created[gte]": String(SINCE()) });
    if (after) qs.set("starting_after", after);
    const res = await fetch(`https://api.stripe.com/v1/charges?${qs}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message ?? `Stripe answered ${res.status}`;
      throw new Error(/permission/i.test(msg) ? "This key can't read charges. Give the restricted key Read access to Charges." : msg);
    }
    for (const c of body.data ?? []) {
      if (c.status !== "succeeded" || !c.paid) continue;
      const net = ((c.amount_captured ?? c.amount) - (c.amount_refunded ?? 0)) / 100;
      if (net > 0) items.push({ at: c.created, amount: net, currency: String(c.currency).toUpperCase() });
    }
    if (!body.has_more || !body.data?.length) break;
    after = body.data[body.data.length - 1].id;
  }
  let label: string | null = null;
  try {
    const acc = await fetch("https://api.stripe.com/v1/account", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    if (acc.ok) {
      const a = await acc.json();
      label = a?.settings?.dashboard?.display_name || a?.business_profile?.name || a?.business_profile?.url || null;
    }
  } catch {
    /* the account name is optional */
  }
  return { items, label };
}

/** WooCommerce: paid orders (completed and processing) minus refunds, read with a read-only REST key. */
export async function readWooIncome(storeUrl: string, ck: string, cs: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const origin = normaliseStoreUrl(storeUrl);
  if (!origin) throw new Error("Enter the store address, starting with https://");
  const auth = "Basic " + Buffer.from(`${ck}:${cs}`).toString("base64");
  const after = new Date(SINCE() * 1000).toISOString();
  const items: IncomeItem[] = [];
  for (let page = 1; page <= 60; page++) {
    const qs = new URLSearchParams({ per_page: "100", page: String(page), after, status: "completed,processing", orderby: "date", order: "asc" });
    const res = await fetch(`${origin}/wp-json/wc/v3/orders?${qs}`, { headers: { Authorization: auth }, cache: "no-store", redirect: "error" });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new Error("WooCommerce refused the key. Check that it is a Read key for this store.");
      throw new Error(`The store answered ${res.status}. Check the address and that the WooCommerce REST API is on.`);
    }
    const orders = (await res.json().catch(() => [])) as Array<Record<string, unknown>>;
    for (const o of orders) {
      const total = Number(o.total ?? 0);
      const refunds = Array.isArray(o.refunds) ? (o.refunds as Array<{ total?: string }>).reduce((s, r) => s + Math.abs(Number(r.total ?? 0)), 0) : 0;
      const net = total - refunds;
      const at = Math.floor(new Date(String(o.date_paid_gmt ?? o.date_created_gmt) + "Z").getTime() / 1000);
      if (net > 0 && Number.isFinite(at)) items.push({ at, amount: net, currency: String(o.currency ?? "USD").toUpperCase() });
    }
    if (orders.length < 100) break;
  }
  return { items, label: new URL(origin).hostname };
}
