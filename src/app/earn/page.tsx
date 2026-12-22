import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, ChevronDown, Code2, Megaphone, ShieldCheck, Users } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PayoutMethodIcon from "@/components/ui/PayoutMethodIcon";
import { REFERRAL_MIN_WITHDRAWAL_USD, REFERRAL_RATE, REFERRAL_WINDOW_DAYS, REF_COOKIE_DAYS } from "@/lib/referral-config";
import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";

// Dec 21, 2026: public "Refer & Earn" page (migration 087). Explains the
// program to anyone, including people without an account (Facebook group
// admins, YouTubers, web developers), and holds the program rules.
export const metadata: Metadata = {
  title: "Refer & Earn | Durqo",
  description: `Earn ${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee when people you refer buy or sell an online business. Get paid to bank transfer, PayPal, Wise, bKash, Rocket or Nagad.`,
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Refer & Earn | Durqo",
    description: `Earn ${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee on every deal you bring.`,
  },
};

const pct = Math.round(REFERRAL_RATE * 100);
const years = Math.round(REFERRAL_WINDOW_DAYS / 365);
const lowRate = SUCCESS_FEE_TIERS[0].rate;
const example = 1000;
const exampleFee = example * lowRate;
const exampleEarn = exampleFee * REFERRAL_RATE;
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

// Dec 21, 2026 (v2): premium redesign from the user's reference concept:
// example-commission card in the hero, numbered timeline, key-numbers
// strip, "Who it's for" columns, collapsible rules and a dark closing band.
const STEPS = [
  { title: "Get your link", text: "Every Durqo account has its own referral link in Refer & Earn." },
  { title: "Share it", text: "Send it to buyers and sellers in your groups, audience or client list." },
  { title: "They complete a deal", text: `When they buy or sell a business, you earn ${pct}% of Durqo's fee.` },
  { title: "Withdraw your earnings", text: `Request a payout once you reach $${REFERRAL_MIN_WITHDRAWAL_USD}.` },
];

const FACTS = [
  { value: `${REF_COOKIE_DAYS} days`, label: "to sign up after the first click" },
  { value: `${years} years`, label: "of commission on their deals" },
  { value: `$${REFERRAL_MIN_WITHDRAWAL_USD}`, label: "minimum withdrawal" },
];

const AUDIENCE = [
  { icon: Users, title: "Community admins", text: "Facebook groups and communities where people buy and sell websites, pages and channels." },
  { icon: Megaphone, title: "Creators", text: "YouTubers and writers covering freelancing, blogging, e-commerce and online income." },
  { icon: Code2, title: "Developers & agencies", text: "Clients who want to sell a site you built, or buy one you can run for them." },
];

const PAYOUTS = [
  { id: "bank_transfer", label: "Bank Transfer" },
  { id: "paypal", label: "PayPal" },
  { id: "wise", label: "Wise" },
  { id: "bkash", label: "bKash" },
  { id: "rocket", label: "Rocket" },
  { id: "nagad", label: "Nagad" },
];

const RULES: { title: string; summary: string; items: string[] }[] = [
  {
    title: "Eligibility",
    summary: "Who can take part in the program.",
    items: [
      "Any Durqo account, buyer or seller, can take part. Your link is in Refer & Earn in your dashboard.",
      "You can't refer yourself or use more than one account.",
    ],
  },
  {
    title: "Qualifying deals",
    summary: "Which deals earn a commission.",
    items: [
      "Any completed purchase or sale by someone you referred, whether they are the buyer or the seller.",
      "A deal counts once the order is completed, which is when the buyer approves the transfer.",
      "Cancelled or refunded deals, and deals you are part of yourself, don't earn a commission.",
    ],
  },
  {
    title: "Commission & payouts",
    summary: "How earnings are calculated and when you can withdraw.",
    items: [
      `You earn ${pct}% of the success fee Durqo earns on the deal. Durqo's fee is ${SUCCESS_FEE_TIERS.map((t) => fmtRate(t.rate)).join(", ")} depending on the sale price.`,
      `Withdrawals start at $${REFERRAL_MIN_WITHDRAWAL_USD} and need a verified identity, the same as seller payouts.`,
      "Payouts go to Bank Transfer, PayPal, Wise, bKash, Rocket or Nagad. bKash, Rocket and Nagad are paid in taka at the day's rate, within their daily and monthly limits.",
    ],
  },
  {
    title: "Referral period",
    summary: "The signup window and how long deals qualify.",
    items: [
      `A referral counts when someone opens your link and creates a new Durqo account within ${REF_COOKIE_DAYS} days. Existing accounts can't be referred.`,
      "If someone opened more than one referral link, the first one counts.",
      `You earn on their deals for ${years} years from the day they join.`,
    ],
  },
  {
    title: "Other terms",
    summary: "Important limits and program conditions.",
    items: [
      "No spam, fake reviews, paid ads on Durqo's name, or misleading claims such as promising profits. Durqo can withhold commissions earned this way and close the referral account.",
      "Durqo may change these rules or the commission rate. Commissions already available are paid under the rules that applied when they were earned.",
    ],
  },
];

export default function EarnPage() {
  return (
    <main className="bg-paper">
      {/* Hero */}
      <section className="border-b border-rule">
        <Container>
          <div className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-16">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-brand">Refer &amp; Earn</div>
              <h1 className="mt-4 text-[40px] font-extrabold leading-[1.05] tracking-tight text-ink sm:text-[60px]">
                Earn {pct}% of
                <br />
                Durqo&rsquo;s fee
              </h1>
              <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-ink-soft">
                Refer buyers and sellers of online businesses. Earn when they complete a deal on Durqo.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="/dashboard/referrals" size="lg">
                  Get your referral link
                  <ArrowRight size={16} />
                </Button>
                <Button href="/register" variant="secondary" size="lg">
                  Create a free account
                </Button>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm text-ink-faint">
                <BadgeCheck size={16} className="text-brand" /> Free to join. Every Durqo account has a link.
              </div>
            </div>

            <div className="relative">
              <div className="pointer-events-none absolute -inset-6 rounded-[32px] bg-gradient-to-br from-brand-soft/70 via-transparent to-transparent blur-2xl" aria-hidden />
              <div className="relative rounded-3xl border border-rule bg-paper-raised p-7 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.28)] sm:p-8">
                <div className="text-lg font-bold tracking-tight text-ink">Example commission</div>
                <dl className="mt-6 text-[15px]">
                  <div className="flex items-center justify-between border-b border-rule py-4">
                    <dt className="text-ink-soft">Sale price</dt>
                    <dd className="mono font-semibold text-ink">{usd(example)}</dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-rule py-4">
                    <dt className="text-ink-soft">Durqo&rsquo;s fee ({fmtRate(lowRate)})</dt>
                    <dd className="mono font-semibold text-ink">{usd(exampleFee)}</dd>
                  </div>
                  <div className="flex items-center justify-between pt-5">
                    <dt className="font-bold text-ink">Your commission ({pct}%)</dt>
                    <dd className="mono text-3xl font-extrabold tracking-tight text-brand">{usd(exampleEarn)}</dd>
                  </div>
                </dl>
                <p className="mt-6 text-xs text-ink-faint">Illustration only. Earnings depend on the deals your referrals complete.</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section className="py-16 sm:py-20">
        <Container>
          <h2 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">How it works</h2>
          <ol className="relative mt-12 grid gap-8 md:grid-cols-4 md:gap-6">
            <div className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-5 hidden h-px bg-rule-strong md:block" aria-hidden />
            <div className="pointer-events-none absolute bottom-5 left-5 top-5 w-px bg-rule-strong md:hidden" aria-hidden />
            {STEPS.map((st, i) => (
              <li key={st.title} className="relative flex gap-4 md:flex-col md:items-center md:text-center">
                <span className="relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white shadow-[0_6px_16px_-6px_rgba(16,185,129,0.6)] ring-[6px] ring-paper">
                  {i + 1}
                </span>
                <div>
                  <div className="text-base font-bold text-ink md:mt-2 md:text-center">{st.title}</div>
                  <p className="mt-1.5 text-left text-sm leading-relaxed text-ink-soft md:mx-auto md:max-w-[24ch] md:text-center">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-14 grid divide-y divide-rule border-y border-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {FACTS.map((f) => (
              <div key={f.label} className="flex items-baseline justify-center gap-2 px-4 py-5 text-center sm:flex-col sm:items-center sm:gap-1">
                <span className="mono text-xl font-extrabold tracking-tight text-ink">{f.value}</span>
                <span className="text-sm text-ink-soft">{f.label}</span>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Who it's for */}
      <section className="border-t border-rule bg-paper-sunk/50 py-16 sm:py-20">
        <Container>
          <h2 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Who it&rsquo;s for</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-rule">
            {AUDIENCE.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className={i === 0 ? "sm:pr-8" : i === 2 ? "sm:pl-8" : "sm:px-8"}>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                  <Icon size={18} />
                </span>
                <div className="mt-4 text-lg font-bold text-ink">{title}</div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 rounded-2xl border border-rule bg-paper-raised p-6 sm:p-7">
            <div className="flex flex-col gap-5">
              <div>
                <div className="text-lg font-bold text-ink">Get paid your way</div>
                <p className="mt-1 text-sm text-ink-soft">bKash, Rocket and Nagad are paid in taka at the day&rsquo;s rate.</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {PAYOUTS.map((m) => (
                  <div key={m.id} className="flex items-center gap-2.5 rounded-xl border border-rule bg-paper px-3.5 py-2.5">
                    <PayoutMethodIcon method={m.id} size={13} />
                    <span className="whitespace-nowrap text-sm font-semibold text-ink">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Rules */}
      <section id="rules" className="border-t border-rule py-16 sm:py-20">
        <Container>
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <div>
              <h2 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Program rules</h2>
              <div className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-ink-soft">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-brand" />
                <span className="text-left">
                  Clear rules keep the program fair for everyone. Questions? Write to{" "}
                  <Link href="mailto:support@durqo.com" className="font-semibold text-ink hover:underline">
                    support@durqo.com
                  </Link>
                </span>
              </div>
            </div>
            <div className="divide-y divide-rule overflow-hidden rounded-2xl border border-rule bg-paper-raised">
              {RULES.map((r, i) => (
                <details key={r.title} className="group" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 transition-colors hover:bg-paper-sunk/60 sm:px-6 [&::-webkit-details-marker]:hidden">
                    <span className="w-44 shrink-0 text-sm font-bold text-ink">{r.title}</span>
                    <span className="hidden flex-1 text-sm text-ink-soft sm:block">{r.summary}</span>
                    <ChevronDown size={17} className="ml-auto shrink-0 text-ink-faint transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="space-y-2 px-5 pb-5 text-sm leading-relaxed text-ink-soft sm:px-6 sm:pl-[13.5rem]">
                    {r.items.map((it) => (
                      <li key={it} className="flex gap-2.5">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand-strong" aria-hidden />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Closing band */}
      <section className="pb-16 sm:pb-20">
        <Container>
          <div className="relative overflow-hidden rounded-3xl bg-brand-strong px-6 py-12 text-center sm:py-14">
            <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-brand/25 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full bg-brand/20 blur-3xl" aria-hidden />
            <div className="relative">
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Get your referral link</h2>
              <p className="mx-auto mt-3 max-w-[46ch] text-base text-white/70">
                Refer buyers and sellers and earn {pct}% of Durqo&rsquo;s fee on every deal they complete.
              </p>
              <div className="mt-7 flex justify-center">
                <Button href="/dashboard/referrals" size="lg">
                  Get your referral link
                  <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
