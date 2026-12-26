// Step 11 (26 Dec 2026): split one real payment fee across the orders it
// paid for, in proportion to each order's amount. Cents are kept exact: the
// last order takes any rounding remainder so the parts add up to the fee.
export function splitFee(feeTotal: number, orders: { id: string; amount: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!orders.length || !Number.isFinite(feeTotal) || feeTotal < 0) return out;
  const totalCents = Math.round(feeTotal * 100);
  const sum = orders.reduce((s, o) => s + Math.max(0, o.amount), 0);
  let given = 0;
  orders.forEach((o, i) => {
    const cents =
      i === orders.length - 1
        ? totalCents - given
        : sum > 0
          ? Math.round((totalCents * Math.max(0, o.amount)) / sum)
          : Math.round(totalCents / orders.length);
    given += cents;
    out.set(o.id, cents / 100);
  });
  return out;
}

/** SSLCommerz reports what the merchant receives (store_amount); the rest is its fee. */
export function sslcommerzFee(amount: unknown, storeAmount: unknown): number | null {
  const a = Number(amount);
  const s = Number(storeAmount);
  if (!Number.isFinite(a) || !Number.isFinite(s) || s > a || s <= 0) return null;
  return Math.round((a - s) * 100) / 100;
}
