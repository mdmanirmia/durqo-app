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

// ---------------------------------------------------------------------------
// 1 Jan 2027: token-based income sources (token-income.ts). Every reader
// only lists sales; nothing is ever created, changed or refunded.

const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "CLP", "ISK", "HUF", "TWD", "UGX", "XOF", "XAF", "PYG", "RWF"]);
const minorToMajor = (v: unknown, cur: string) => Number(v ?? 0) / (ZERO_DECIMAL.has(cur) ? 1 : 100);

/** Paddle Billing: completed and paid transactions, grand total after adjustments (refunds, credits). */
export async function readPaddleIncome(key: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const base = key.startsWith("pdl_sdbx_") ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
  const since = new Date(SINCE() * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  let url: string | null = `${base}/transactions?status=completed,paid&per_page=30&order_by=created_at[ASC]&created_at[GTE]=${encodeURIComponent(since)}`;
  const items: IncomeItem[] = [];
  for (let page = 0; page < 200 && url; page++) {
    const res: Response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      // 2 Jan 2027: Paddle answers 403 both for a wrong key (code
      // authentication_*) and for a key without permission (forbidden).
      const code = String(body?.error?.code ?? "");
      if (res.status === 401 || code.startsWith("authentication") || code === "invalid_token")
        throw new Error("Paddle refused the key. Check that you pasted the whole API key, from the live (not sandbox) account.");
      if (res.status === 403) throw new Error("This key can't read transactions. Give it the Transactions: Read permission.");
      throw new Error(body?.error?.detail ?? `Paddle answered ${res.status}`);
    }
    for (const t of body.data ?? []) {
      const totals = t?.details?.adjusted_totals ?? t?.details?.totals;
      const cur = String(totals?.currency_code ?? t?.currency_code ?? "USD").toUpperCase();
      const amount = minorToMajor(totals?.grand_total ?? totals?.total, cur);
      const at = Math.floor(new Date(t.billed_at ?? t.created_at).getTime() / 1000);
      if (amount > 0 && Number.isFinite(at)) items.push({ at, amount, currency: cur });
    }
    const p = body?.meta?.pagination;
    url = p?.has_more && p?.next ? String(p.next) : null;
  }
  return { items, label: null };
}

/** Lemon Squeezy: paid and partly refunded orders, total minus the refunded amount. */
export async function readLemonSqueezyIncome(key: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const since = SINCE();
  const headers = { Authorization: `Bearer ${key}`, Accept: "application/vnd.api+json" };
  let url: string | null = "https://api.lemonsqueezy.com/v1/orders?sort=-createdAt&page%5Bsize%5D=100";
  const items: IncomeItem[] = [];
  let label: string | null = null;
  for (let page = 0; page < 200 && url; page++) {
    const res: Response = await fetch(url, { headers, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new Error("Lemon Squeezy refused the key. Check that you pasted the whole API key.");
      throw new Error(body?.errors?.[0]?.detail ?? `Lemon Squeezy answered ${res.status}`);
    }
    let older = false;
    for (const o of body.data ?? []) {
      const a = o?.attributes ?? {};
      const at = Math.floor(new Date(a.created_at).getTime() / 1000);
      if (at < since) {
        older = true;
        continue;
      }
      if (a.status !== "paid" && a.status !== "partial_refund") continue;
      const cur = String(a.currency ?? "USD").toUpperCase();
      const amount = minorToMajor(Number(a.total ?? 0) - Number(a.refunded_amount ?? 0), cur);
      if (amount > 0) items.push({ at, amount, currency: cur });
    }
    if (older) break;
    url = body?.links?.next ? String(body.links.next) : null;
  }
  try {
    const s = await fetch("https://api.lemonsqueezy.com/v1/stores", { headers, cache: "no-store" });
    if (s.ok) label = (await s.json())?.data?.[0]?.attributes?.name ?? null;
  } catch {
    /* the store name is optional */
  }
  return { items, label };
}

const GUMROAD_SYMBOL: Record<string, string> = { $: "USD", "US$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY", A$: "AUD", C$: "CAD", "₱": "PHP" };

/** Gumroad: sales that weren't fully refunded or charged back. Prices are in cents. */
export async function readGumroadIncome(token: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const after = new Date(SINCE() * 1000).toISOString().slice(0, 10);
  const headers = { Authorization: `Bearer ${token}` };
  let pageKey: string | null = null;
  const items: IncomeItem[] = [];
  for (let page = 0; page < 400; page++) {
    const qs = new URLSearchParams({ after });
    if (pageKey) qs.set("page_key", pageKey);
    const res = await fetch(`https://api.gumroad.com/v2/sales?${qs}`, { headers, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.success === false) {
      if (res.status === 401) throw new Error("Gumroad refused the token. Generate a new access token and paste it again.");
      if (res.status === 403) throw new Error("This token can't read sales (it needs the view_sales scope).");
      throw new Error(body?.message ?? `Gumroad answered ${res.status}`);
    }
    for (const s of body.sales ?? []) {
      if (s.refunded || s.chargedback) continue;
      const cur = GUMROAD_SYMBOL[String(s.currency_symbol ?? "$").trim()] ?? "USD";
      const amount = minorToMajor(s.price, cur);
      const at = Math.floor(new Date(s.created_at).getTime() / 1000);
      if (amount > 0 && Number.isFinite(at)) items.push({ at, amount, currency: cur });
    }
    pageKey = body.next_page_key ? String(body.next_page_key) : null;
    if (!pageKey) break;
  }
  let label: string | null = null;
  try {
    const u = await fetch("https://api.gumroad.com/v2/user", { headers, cache: "no-store" });
    if (u.ok) {
      const j = await u.json();
      label = j?.user?.name || j?.user?.url || null;
    }
  } catch {
    /* the account name is optional */
  }
  return { items, label };
}

/** Envato Market: the author's earnings per month (USD), as Envato reports them. */
export async function readEnvatoIncome(token: string): Promise<{ items: IncomeItem[]; label: string | null }> {
  const headers = { Authorization: `Bearer ${token}` };
  const res = await fetch("https://api.envato.com/v1/market/private/user/earnings-and-sales-by-month.json", { headers, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new Error("Envato refused the token. Check that you pasted the whole personal token.");
    if (res.status === 403) throw new Error("This token can't read earnings. Tick View your account financial history when you create it.");
    throw new Error(body?.error ?? `Envato answered ${res.status}`);
  }
  const since = SINCE();
  const items: IncomeItem[] = [];
  for (const m of body["earnings-and-sales-by-month"] ?? []) {
    const d = new Date(String(m.month));
    if (Number.isNaN(d.getTime())) continue;
    // One item per month, dated mid-month so it lands in that month in UTC.
    const at = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), 15) / 1000);
    const amount = Number(m.earnings ?? 0);
    if (at >= since && amount > 0) items.push({ at, amount, currency: "USD" });
  }
  let label: string | null = null;
  try {
    const u = await fetch("https://api.envato.com/v1/market/private/user/username.json", { headers, cache: "no-store" });
    if (u.ok) label = (await u.json())?.username ?? null;
  } catch {
    /* the username is optional */
  }
  return { items, label };
}
