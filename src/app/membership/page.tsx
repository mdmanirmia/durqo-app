import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BellRing, Check, Clock3, Columns3, EyeOff, FileBarChart, Headphones, History, ListFilter, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_FEATURES, NEVER_FOR_SALE, PERKS, PLAN_NAME, PLAN_PRICE_USD_MONTH, paidPlanSwitchedOn, type Perk } from "@/lib/membership";

// Step 20 (Dec 26, 2026): the buyer plans page. While the paid plan is
// switched off, only admins can open it (everyone else gets a 404), and
// nothing can be bought.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buyer plans | Durqo", robots: { index: false, follow: false } };

const ICON: Record<Perk["id"], typeof Zap> = {
  instant_alerts: Zap,
  price_history: History,
  priority_funds_review: Clock3,
  saved_searches: ListFilter,
  compare: Columns3,
  market_report: FileBarChart,
  priority_support: Headphones,
};

export default async function MembershipPage() {
  const on = paidPlanSwitchedOn();
  let isAdmin = false;
  if (!on) {
    const supabase = await createClient();
    const admin = createAdminClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    if (user && admin) isAdmin = (await admin.from("profiles").select("role").eq("id", user.id).maybeSingle()).data?.role === "admin";
    if (!isAdmin) notFound();
  }
  const price = PLAN_PRICE_USD_MONTH;

  return (
    <main className="dash-bg min-h-screen">
      {!on && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-900">
          <EyeOff size={15} className="mr-1.5 inline -mt-0.5" />
          <b>Switched off.</b> Only admins can see this page. Nobody can buy the paid plan until the owner approves the name, price and launch.
        </div>
      )}

      <section className="relative overflow-hidden bg-[radial-gradient(60%_90%_at_50%_0%,rgba(16,185,129,0.25),transparent_60%),linear-gradient(180deg,#0B1324,#0E1A30)] px-4 pb-32 pt-14 text-center text-white">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200 ring-1 ring-white/15">
          <Sparkles size={13} /> Buyer plans
        </p>
        <h1 className="mx-auto mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-5xl">Find your next business first</h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-7 text-white/75">
          Everything you need to buy safely is free. {PLAN_NAME} adds speed and better information for buyers who are ready to move.
        </p>
      </section>

      <div className="mx-auto -mt-24 max-w-5xl px-4 pb-16">
        <div className="grid gap-5 md:grid-cols-2">
          {/* Free */}
          <div className="rounded-3xl border border-rule bg-paper-raised p-7 shadow-[var(--shadow-lift)]">
            <p className="text-sm font-semibold text-ink-soft">Free</p>
            <p className="mt-2 text-4xl font-semibold text-ink">$0</p>
            <p className="mt-1 text-sm text-ink-soft">For every buyer, always.</p>
            <ul className="mt-6 space-y-3 text-sm">
              {FREE_FEATURES.map((f) => (
                <li key={f} className="flex gap-2.5 text-ink">
                  <Check size={17} className="mt-0.5 shrink-0 text-[#047857]" /> {f}
                </li>
              ))}
            </ul>
            <Link href="/buy" className="mt-7 inline-flex w-full items-center justify-center rounded-xl border border-rule px-5 py-3 text-sm font-semibold text-ink hover:border-brand">
              Browse businesses
            </Link>
          </div>

          {/* Paid */}
          <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#0B1324,#132544)] p-7 text-white shadow-[var(--shadow-lift)] ring-1 ring-emerald-400/30">
            <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-brand/25 blur-3xl" />
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              {PLAN_NAME} <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">for serious buyers</span>
            </p>
            <p className="mt-2 text-4xl font-semibold">{price != null ? `$${price}` : "Price soon"}{price != null && <span className="text-base font-normal text-white/60"> / month</span>}</p>
            <p className="mt-1 text-sm text-white/65">Everything in Free, plus:</p>
            <ul className="mt-6 space-y-3 text-sm">
              {PERKS.map((p) => {
                const Icon = ICON[p.id];
                return (
                  <li key={p.id} className="flex gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-emerald-300 ring-1 ring-white/10">
                      <Icon size={15} />
                    </span>
                    <span>
                      <b className="font-semibold">{p.title}</b>
                      {!p.ready && <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/60">Coming later</span>}
                      <span className="block text-[13px] leading-5 text-white/65">{p.text}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <button type="button" disabled className="mt-7 inline-flex w-full cursor-not-allowed items-center justify-center rounded-xl bg-brand/40 px-5 py-3 text-sm font-semibold text-white/80">
              Not available yet
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <ShieldCheck size={18} className="text-[#047857]" /> Trust can&rsquo;t be bought
            </p>
            <p className="mt-2 text-sm leading-6 text-ink-soft">These come only from Durqo&rsquo;s checks, on every plan. A membership never changes them.</p>
            <ul className="mt-3 space-y-1.5 text-sm text-ink">
              {NEVER_FOR_SALE.map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-faint" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <BellRing size={18} className="text-[#047857]" /> Fair to sellers
            </p>
            <p className="mt-2 text-sm leading-6 text-ink-soft">
              Every listing stays open to every buyer from the day it goes live. Members only hear about it sooner, so sellers never lose buyers.
              Messaging sellers and making offers stay free.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
