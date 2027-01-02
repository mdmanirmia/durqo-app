"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, TrendingUp } from "lucide-react";
import Button from "@/components/ui/Button";
import { valuationCategoryOptions, getCategoryMetricConfig, BUSINESS_AGE_OPTIONS, VALUATION_MAX_MONTHLY_USD, type ValuationBasis } from "@/lib/valuation";
import { submitValuationLead, type ValuationLeadOutcome } from "./actions";
import { trackValuationSubmitted } from "@/lib/analytics";

const CATEGORY_OPTIONS = valuationCategoryOptions();

const BASIS_NOTE: Record<ValuationBasis, string> = {
  profit: "Based on the monthly profit you shared and what similar businesses actually sold for.",
  revenue: "Your business isn't profitable yet, so this range is based on monthly revenue instead of profit.",
  floor: "You didn't share any revenue or profit, so this is a rough starting range only.",
  durqo_sales: "Based on real sales on Durqo.",
};

type Step = "business" | "contact" | "result";

export default function ValuationForm() {
  const [step, setStep] = useState<Step>("business");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ValuationLeadOutcome | null>(null);

  const [categoryId, setCategoryId] = useState(CATEGORY_OPTIONS[0]?.id ?? "");
  const [monthlyRevenue, setMonthlyRevenue] = useState("");
  const [monthlyProfit, setMonthlyProfit] = useState("");
  const [businessAgeYears, setBusinessAgeYears] = useState(String(BUSINESS_AGE_OPTIONS[2].value));
  const [categoryMetricValue, setCategoryMetricValue] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const categoryMetric = getCategoryMetricConfig(categoryId);

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    // A value typed for one category's metric (e.g. Subscribers) almost
    // never means the same thing for another (e.g. Total Downloads) — clear
    // it rather than silently carrying it over.
    setCategoryMetricValue("");
  }

  // 1 Jan 2027 (owner): profit can never be higher than revenue. A lead with
  // $0 revenue and $50,000 profit got a $1.6M-$2.7M estimate.
  const profitTooHigh = (Number(monthlyProfit) || 0) > (Number(monthlyRevenue) || 0);

  function handleBusinessSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rev = Number(monthlyRevenue) || 0;
    const prof = Number(monthlyProfit) || 0;
    if (rev < 0 || prof < 0) {
      setError("Revenue and profit can't be negative. Leave them at 0 if the business hasn't made money yet.");
      return;
    }
    if (profitTooHigh) {
      setError(
        rev === 0
          ? "Profit can't be more than $0 when revenue is $0. Profit is what's left from revenue after costs, so enter your revenue too."
          : "Monthly profit can't be more than monthly revenue. Profit is what's left from revenue after costs."
      );
      return;
    }
    if (rev > VALUATION_MAX_MONTHLY_USD) {
      setError("Please check your monthly revenue: it looks too high for this tool. Contact Durqo for a valuation of a larger business.");
      return;
    }
    setError(null);
    setStep("contact");
  }

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const outcome = await submitValuationLead({
        name,
        email,
        categoryId,
        monthlyRevenue: Number(monthlyRevenue) || 0,
        monthlyProfit: Number(monthlyProfit) || 0,
        businessAgeYears: Number(businessAgeYears) || 0,
        categoryMetricValue: categoryMetric && categoryMetricValue !== "" ? Number(categoryMetricValue) || 0 : undefined,
      });
      trackValuationSubmitted({ category: categoryId });
      setResult(outcome);
      setStep("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";
  const labelClass = "text-sm font-semibold text-ink-soft";

  if (step === "result" && result) {
    // A quick visual "where does this land" bar next to the number - scaled
    // against a ceiling a bit above the high end so the filled band never
    // touches either edge of the track.
    const scaleMax = Math.max(result.high * 1.3, 1);
    const lowPct = Math.min(100, (result.low / scaleMax) * 100);
    const highPct = Math.min(100, (result.high / scaleMax) * 100);
    return (
      <div className="rounded-2xl border border-rule bg-paper-raised p-6 shadow-[0_28px_56px_-30px_rgba(11,19,36,0.4)] sm:p-8">
        <span className="eyebrow mb-3 flex items-center gap-2 text-brand-strong">
          <CheckCircle2 size={15} />
          Your estimate is ready
        </span>
        <div className="rounded-xl bg-brand-soft p-5">
          <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-brand-strong/70">
            Estimated valuation range for your {result.categoryName.toLowerCase()} business
          </p>
          <p className="mono mt-1 text-3xl font-bold text-brand-strong">
            ${result.low.toLocaleString("en-US")} &ndash; ${result.high.toLocaleString("en-US")}
          </p>
          <div className="mt-4 h-2 rounded-full bg-black/10">
            <div
              className="h-full rounded-full bg-brand-strong"
              style={{ marginLeft: `${lowPct}%`, width: `${Math.max(highPct - lowPct, 3)}%` }}
            />
          </div>
        </div>
        {result.basis === "durqo_sales" ? (
          // Step 22 (Dec 26, 2026): say exactly what the range is based on.
          <p className="mt-4 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm leading-relaxed text-[#064E3B]">
            <b>Based on {result.salesCount} real Durqo sales.</b> {result.categoryName} businesses that sold on Durqo in the last 24 months went for{" "}
            {result.multipleLow}&times; to {result.multipleHigh}&times; their yearly {result.measure} (the middle half of those sales).
          </p>
        ) : (
          <>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">{BASIS_NOTE[result.basis]}</p>
            {result.basis === "profit" && (
              <p className="mt-1 text-xs leading-relaxed text-ink-faint">
                Where the range comes from: what similar online businesses sold for on Durqo and major marketplaces such as Flippa, Empire Flippers, Acquire.com and FE International. Weaker businesses can sell for less.
              </p>
            )}
          </>
        )}
        {categoryMetric && categoryMetricValue !== "" && result.basis !== "durqo_sales" && (
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            We also factored in the {categoryMetric.label.toLowerCase()} you shared ({Number(categoryMetricValue).toLocaleString("en-US")}).
          </p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
          This is an illustrative estimate, not an appraisal, an offer, or a guarantee of your final sale price. Your
          actual sale price depends on buyer interest, verified financials and market conditions. We&rsquo;ve emailed
          this estimate to you, and a member of the Durqo team may reach out to help.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button href="/register?as=seller" size="lg">
            Create your listing
            <ArrowRight size={16} />
          </Button>
          <Button href="/contact?subject=valuation" variant="secondary" size="lg">
            Talk to our team
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-rule bg-paper-raised p-6 shadow-[0_28px_56px_-30px_rgba(11,19,36,0.4)] sm:p-8">
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide">
          <span className={step === "business" ? "text-brand-strong" : "text-ink-faint"}>1. Your business</span>
          <span className={step === "contact" ? "text-brand-strong" : "text-ink-faint"}>2. Get your estimate</span>
        </div>
        <div
          className="flex gap-1.5"
          role="progressbar"
          aria-valuenow={step === "contact" ? 2 : 1}
          aria-valuemin={1}
          aria-valuemax={2}
        >
          <div className="h-1.5 flex-1 rounded-full bg-brand-strong" />
          <div
            className={`h-1.5 flex-1 rounded-full transition-colors ${step === "contact" ? "bg-brand-strong" : "bg-rule"}`}
          />
        </div>
      </div>

      {step === "business" && (
        <form onSubmit={handleBusinessSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className={labelClass} htmlFor="categoryId">Business category</label>
            <select
              id="categoryId"
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={inputClass}
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className={labelClass} htmlFor="monthlyRevenue">Monthly revenue (USD)</label>
              <input
                id="monthlyRevenue"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="e.g. 8500"
                value={monthlyRevenue}
                onChange={(e) => setMonthlyRevenue(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelClass} htmlFor="monthlyProfit">Monthly profit (USD)</label>
              <input
                id="monthlyProfit"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="e.g. 3200"
                value={monthlyProfit}
                onChange={(e) => setMonthlyProfit(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={labelClass} htmlFor="businessAgeYears">How long has it been running?</label>
            <select
              id="businessAgeYears"
              value={businessAgeYears}
              onChange={(e) => setBusinessAgeYears(e.target.value)}
              className={inputClass}
            >
              {BUSINESS_AGE_OPTIONS.map((o) => (
                <option key={o.label} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          {categoryMetric && (
            <div className="flex flex-col gap-1.5">
              <label className={labelClass} htmlFor="categoryMetricValue">
                {categoryMetric.label}
                {categoryMetric.sourceHint && <span className="font-normal text-ink-faint"> ({categoryMetric.sourceHint})</span>}
              </label>
              <input
                id="categoryMetricValue"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder={categoryMetric.placeholder}
                value={categoryMetricValue}
                onChange={(e) => setCategoryMetricValue(e.target.value)}
                className={inputClass}
              />
              <p className="text-xs leading-relaxed text-ink-faint">{categoryMetric.helpText}</p>
            </div>
          )}
          <p className="text-xs leading-relaxed text-ink-faint">
            Leave revenue and profit at 0 if your business hasn&rsquo;t made money yet (e.g. a domain or a brand-new
            project) - you&rsquo;ll still get a rough starting range.
          </p>
          {error && <p className="text-sm font-medium text-danger">{error}</p>}
          <Button type="submit" size="lg" className="mt-1">
            Continue
            <ArrowRight size={16} />
          </Button>
        </form>
      )}

      {step === "contact" && (
        <form onSubmit={handleContactSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className={labelClass} htmlFor="name">Your name</label>
              <input
                id="name"
                required
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelClass} htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                required
                placeholder="you@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <p className="text-xs leading-relaxed text-ink-faint">
            We&rsquo;ll email you this estimate and may reach out to help you sell. We won&rsquo;t share your details
            with anyone else.
          </p>
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setStep("business")}
              className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink"
            >
              <ArrowLeft size={15} />
              Back
            </button>
            <Button type="submit" size="lg" disabled={loading} className="ml-auto">
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Calculating...
                </>
              ) : (
                <>
                  <TrendingUp size={16} />
                  Get my free estimate
                </>
              )}
            </Button>
          </div>
        </form>
      )}

      {step === "business" && (
        <p className="mt-5 text-xs text-ink-faint">
          Already know your numbers and ready to sell? <Link href="/register?as=seller" className="font-semibold text-brand-strong hover:underline">List your business directly</Link>.
        </p>
      )}
    </div>
  );
}
