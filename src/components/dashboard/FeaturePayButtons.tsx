"use client";

import { useState } from "react";
import { CreditCard, Landmark, Loader2 } from "lucide-react";

// Dec 21, 2026: payment choice for a Featured purchase. Calls
// /api/featured/init and sends the browser to SSLCommerz or Stripe.
export default function FeaturePayButtons({ listingId }: { listingId: string }) {
  const [busy, setBusy] = useState<"bdt" | "card" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pay(method: "bdt" | "card") {
    if (busy) return;
    setBusy(method);
    setError(null);
    try {
      const res = await fetch("/api/featured/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, method }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Couldn't open the payment page.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => pay("bdt")}
        disabled={!!busy}
        className="flex w-full items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft/70 px-4 py-3 text-left transition-colors hover:border-brand disabled:opacity-60"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-paper-raised text-brand-hover">
          {busy === "bdt" ? <Loader2 size={18} className="animate-spin" /> : <Landmark size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Pay in BDT</span>
          <span className="block text-xs text-ink-faint">bKash, Nagad, Rocket, Card or Bank via SSLCommerz</span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => pay("card")}
        disabled={!!busy}
        className="flex w-full items-center gap-3 rounded-xl border border-rule-strong px-4 py-3 text-left transition-colors hover:border-brand/50 hover:bg-brand-soft/30 disabled:opacity-60"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-paper-raised text-ink-soft">
          {busy === "card" ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Pay by Card</span>
          <span className="block text-xs text-ink-faint">Any country&rsquo;s card, charged in USD via Stripe</span>
        </span>
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
