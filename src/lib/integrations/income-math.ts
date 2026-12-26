// Pure helpers for connected income (Step 13). No network, easy to test.

export type IncomeItem = { at: number; amount: number; currency: string }; // at = unix seconds, amount in major units
export type MonthIncome = { month: string; amount: number; orders: number }; // month = "YYYY-MM"

/** Stripe restricted keys only (rk_live_ / rk_test_): never a full secret key. */
export function isStripeRestrictedKey(k: string) {
  return /^rk_(live|test)_[A-Za-z0-9]{20,}$/.test(k.trim());
}

/** WooCommerce REST keys: ck_ / cs_ followed by 40 hex characters. */
export function isWooKeyPair(ck: string, cs: string) {
  return /^ck_[a-f0-9]{40}$/.test(ck.trim()) && /^cs_[a-f0-9]{40}$/.test(cs.trim());
}

/** https store address without path tricks; returns the origin or null. */
export function normaliseStoreUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** The currency with the most money, and its monthly totals. */
export function monthlyTotals(items: IncomeItem[]): { currency: string | null; months: MonthIncome[] } {
  if (!items.length) return { currency: null, months: [] };
  const byCur = new Map<string, number>();
  for (const i of items) byCur.set(i.currency, (byCur.get(i.currency) ?? 0) + i.amount);
  const currency = [...byCur.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const m = new Map<string, MonthIncome>();
  for (const i of items) {
    if (i.currency !== currency) continue;
    const key = new Date(i.at * 1000).toISOString().slice(0, 7);
    const cur = m.get(key) ?? { month: key, amount: 0, orders: 0 };
    cur.amount += i.amount;
    cur.orders += 1;
    m.set(key, cur);
  }
  return {
    currency,
    months: [...m.values()].map((x) => ({ ...x, amount: Math.round(x.amount * 100) / 100 })).sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}

/** The last N completed calendar months, oldest first ("YYYY-MM"). */
export function lastCompleteMonths(n: number, now: Date = new Date()): string[] {
  const out: string[] = [];
  for (let k = n; k >= 1; k--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}
