"use client";

import { useState } from "react";
import { successFeeRate, fmtRate } from "@/lib/fees";
import { REFERRAL_RATE } from "@/lib/referral-config";

// Dec 21, 2026: interactive earnings estimate on /earn. Uses the real
// success-fee schedule (src/lib/fees.ts) so the numbers match what a
// referrer would actually earn on a deal of that size.
const PRICES = [500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000];
const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export default function EarnCalculator() {
  const [pi, setPi] = useState(3);
  const [deals, setDeals] = useState(2);
  const price = PRICES[pi];
  const rate = successFeeRate(price);
  const fee = price * rate;
  const perDeal = Math.round(fee * REFERRAL_RATE * 100) / 100;
  const perYear = perDeal * deals * 12;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-rule bg-paper-raised shadow-[0_30px_80px_-40px_rgba(11,19,36,0.45)]">
      <div className="border-b border-rule px-6 py-5 sm:px-8">
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-faint">Earnings estimate</div>
      </div>
      <div className="space-y-7 px-6 py-7 sm:px-8">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="earn-price" className="text-sm font-semibold text-ink">
              Average sale price
            </label>
            <span className="mono text-xl font-extrabold tracking-tight text-ink">{usd(price)}</span>
          </div>
          <input
            id="earn-price"
            type="range"
            min={0}
            max={PRICES.length - 1}
            step={1}
            value={pi}
            onChange={(e) => setPi(Number(e.target.value))}
            className="dq-range mt-3 w-full"
            style={{ ["--fill" as string]: `${(pi / (PRICES.length - 1)) * 100}%` }}
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-ink-faint">
            <span>$500</span>
            <span>$500,000</span>
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="earn-deals" className="text-sm font-semibold text-ink">
              Referred deals per month
            </label>
            <span className="mono text-xl font-extrabold tracking-tight text-ink">{deals}</span>
          </div>
          <input
            id="earn-deals"
            type="range"
            min={1}
            max={10}
            step={1}
            value={deals}
            onChange={(e) => setDeals(Number(e.target.value))}
            className="dq-range mt-3 w-full"
            style={{ ["--fill" as string]: `${((deals - 1) / 9) * 100}%` }}
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-ink-faint">
            <span>1</span>
            <span>10</span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-paper-sunk px-4 py-3.5">
            <dt className="text-xs text-ink-faint">Durqo&rsquo;s fee ({fmtRate(rate)})</dt>
            <dd className="mono mt-1 text-lg font-bold text-ink">{usd(fee)}</dd>
          </div>
          <div className="rounded-2xl bg-paper-sunk px-4 py-3.5">
            <dt className="text-xs text-ink-faint">You earn per deal</dt>
            <dd className="mono mt-1 text-lg font-bold text-ink">{usd(perDeal)}</dd>
          </div>
        </dl>
      </div>
      <div className="relative overflow-hidden bg-brand-strong px-6 py-6 sm:px-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand/30 blur-3xl" aria-hidden />
        <div className="relative flex items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-white/60">Estimated yearly earnings</div>
            <div className="mono mt-1 text-4xl font-extrabold tracking-tight text-emerald-300 sm:text-5xl">{usd(Math.round(perYear))}</div>
          </div>
          <div className="pb-1 text-right text-[11px] leading-snug text-white/50">
            {deals} deal{deals > 1 ? "s" : ""} a month
            <br />x 12 months
          </div>
        </div>
      </div>
      <p className="px-6 py-3 text-[11px] text-ink-faint sm:px-8">Estimate only. What you earn depends on the deals your referrals actually complete.</p>
    </div>
  );
}
