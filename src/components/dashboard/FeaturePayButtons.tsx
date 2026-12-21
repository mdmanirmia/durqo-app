"use client";

import { useState } from "react";
import { CreditCard, Landmark, Loader2, Lock } from "lucide-react";
import { FEATURED_PRICE_USD } from "@/lib/featured-config";

// Dec 21, 2026: payment for a Featured purchase. The seller first picks the
// currency (owner: "Payment korar somoi currency choose korbe ... BDT or USD
// mention kore dao"):
//   - BDT: SSLCommerz (bKash, Nagad, Rocket, card or bank), in Taka
//   - USD: Stripe, any country's card, in US dollars
// Then one button calls /api/featured/init and sends the browser to that
// gateway. Sellers whose profile country is Bangladesh start on BDT.
export default function FeaturePayButtons({
  listingId,
  bdtAmount,
  defaultCurrency = "BDT",
}: {
  listingId: string;
  bdtAmount: number;
  defaultCurrency?: "BDT" | "USD";
}) {
  const [currency, setCurrency] = useState<"BDT" | "USD">(defaultCurrency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bdt = `৳${bdtAmount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const usd = `$${FEATURED_PRICE_USD}`;

  async function pay() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/featured/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, method: currency === "BDT" ? "bdt" : "card" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Couldn't open the payment page.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  const option = (code: "BDT" | "USD", symbol: string, name: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={currency === code}
      onClick={() => setCurrency(code)}
      disabled={busy}
      className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition-all disabled:opacity-60 ${
        currency === code ? "bg-paper-raised text-ink shadow-[0_1px_3px_rgba(11,19,36,0.15)] ring-1 ring-brand/40" : "text-ink-faint hover:text-ink"
      }`}
    >
      <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${currency === code ? "bg-brand text-white" : "bg-rule text-ink-soft"}`}>{symbol}</span>
      {name}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">Choose your currency</div>
        <div role="radiogroup" aria-label="Payment currency" className="flex gap-1 rounded-xl bg-rule/60 p-1">
          {option("BDT", "৳", "BDT")}
          {option("USD", "$", "USD")}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-rule bg-paper-raised px-4 py-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-strong">
          {currency === "BDT" ? <Landmark size={18} /> : <CreditCard size={18} />}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-ink">
            {currency === "BDT" ? `${bdt} in Bangladeshi Taka` : `${usd} in US dollars`}
          </div>
          <div className="text-xs leading-snug text-ink-faint">
            {currency === "BDT"
              ? "Pay with bKash, Nagad, Rocket, card or bank through SSLCommerz."
              : "Pay with a card from any country through Stripe."}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={15} />}
        {busy ? "Opening secure payment…" : `Pay ${currency === "BDT" ? bdt : usd}`}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
