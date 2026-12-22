import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Gift, Handshake, Link2, Megaphone, Users, Wallet, Code2, ShieldCheck } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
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

export default function EarnPage() {
  return (
    <main>
      <section className="relative overflow-hidden bg-brand-strong py-16 sm:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/25 blur-3xl" aria-hidden />
        <Container>
          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-emerald-300">
              <Gift size={13} /> Refer &amp; Earn
            </span>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight text-white sm:text-5xl">Earn {pct}% of Durqo&rsquo;s fee on every deal you bring</h1>
            <p className="mt-4 max-w-[58ch] text-justify text-base leading-relaxed text-white/75">
              Know people who want to buy or sell a website, YouTube channel, app or online store? Share your Durqo link. When they complete a deal, you earn {pct}% of the fee Durqo makes, paid to bank transfer, PayPal, Wise, bKash, Rocket or Nagad.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button href="/dashboard/referrals" size="lg">
                Get your referral link
                <ArrowRight size={16} />
              </Button>
              <Button href="/register" variant="secondary" size="lg">
                Create a free account
              </Button>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-14 sm:py-16">
        <Container>
          <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">How it works</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-4">
            {[
              { icon: Link2, title: "Get your link", text: "Every Durqo account has its own referral link in Refer & Earn." },
              { icon: Megaphone, title: "Share it", text: `Post it in groups, send it to friends or clients. A click is remembered for ${REF_COOKIE_DAYS} days.` },
              { icon: Handshake, title: "They make a deal", text: `They create a free account and buy or sell a business within ${years} years.` },
              { icon: Wallet, title: "You get paid", text: `${pct}% of Durqo's fee, once the buyer approves the transfer. Withdraw from $${REFERRAL_MIN_WITHDRAWAL_USD}.` },
            ].map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="rounded-2xl border border-rule bg-paper-raised p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                    <Icon size={18} />
                  </span>
                  <span className="mono text-xs font-bold text-ink-faint">0{i + 1}</span>
                </div>
                <div className="mt-4 font-bold text-ink">{title}</div>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="bg-paper-sunk py-14 sm:py-16">
        <Container>
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">What you can earn</h2>
              <p className="mt-3 text-justify text-sm leading-relaxed text-ink-soft">
                Durqo charges the seller a success fee only when a business sells ({SUCCESS_FEE_TIERS.map((t) => fmtRate(t.rate)).join(", ")} depending on the price). You earn {pct}% of that fee. If you referred both the buyer and the seller of a deal, you earn on both sides.
              </p>
            </div>
            <div className="rounded-2xl border border-rule bg-paper-raised p-6">
              <div className="text-xs font-bold uppercase tracking-[0.1em] text-ink-faint">Example</div>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-ink-soft">A website sells for</dt><dd className="mono font-bold text-ink">${example.toLocaleString("en-US")}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">Durqo&rsquo;s fee ({fmtRate(lowRate)})</dt><dd className="mono font-bold text-ink">${exampleFee.toFixed(0)}</dd></div>
                <div className="flex justify-between border-t border-rule pt-3"><dt className="font-bold text-ink">You earn ({pct}%)</dt><dd className="mono text-lg font-extrabold text-brand-strong">${exampleEarn.toFixed(0)}</dd></div>
              </dl>
              <p className="mt-4 text-xs text-ink-faint">Example only. Your earnings depend on the deals your referrals actually complete.</p>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-14 sm:py-16">
        <Container>
          <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">Great for</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Users, title: "Group and community admins", text: "Facebook groups and communities where people buy and sell websites and pages." },
              { icon: Megaphone, title: "YouTubers and creators", text: "Channels about freelancing, blogging, e-commerce and online income." },
              { icon: Code2, title: "Developers and agencies", text: "Clients who want to sell a site you built, or buy one you can run for them." },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-rule bg-paper-raised p-5">
                <Icon size={18} className="text-brand-strong" />
                <div className="mt-3 font-bold text-ink">{title}</div>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section id="rules" className="border-t border-rule py-14 sm:py-16">
        <Container>
          <div className="max-w-3xl">
            <h2 className="flex items-center gap-2 text-2xl font-extrabold text-ink">
              <ShieldCheck size={22} className="text-brand-strong" /> Program rules
            </h2>
            <ol className="mt-5 list-decimal space-y-2 pl-5 text-justify text-sm leading-relaxed text-ink-soft">
              <li>Any Durqo account can take part. Your link is in Refer &amp; Earn in your dashboard.</li>
              <li>A referral counts when someone opens your link and creates a new Durqo account within {REF_COOKIE_DAYS} days. Existing accounts can&rsquo;t be referred, and if someone opened more than one referral link, the first one counts.</li>
              <li>You earn {pct}% of the success fee Durqo earns on each deal your referral completes, as buyer or seller, within {years} years of joining.</li>
              <li>A commission becomes available when the order is completed (the buyer approves the transfer). Cancelled or refunded deals earn nothing.</li>
              <li>You can&rsquo;t refer yourself, use more than one account, or earn on a deal you are part of.</li>
              <li>Withdrawals start at ${REFERRAL_MIN_WITHDRAWAL_USD} and need a verified identity, the same as seller payouts. bKash, Rocket and Nagad are paid in taka at the day&rsquo;s rate, within their daily and monthly limits.</li>
              <li>No spam, fake reviews, paid ads on Durqo&rsquo;s name, or misleading claims (for example, promising profits). Durqo can withhold commissions earned this way and close the referral account.</li>
              <li>Durqo may change these rules or the commission rate. Commissions already available are paid under the rules that applied when they were earned.</li>
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button href="/dashboard/referrals" size="lg">
                Get your referral link
                <ArrowRight size={16} />
              </Button>
              <span className="flex items-center gap-1.5 text-sm text-ink-faint">
                <BadgeCheck size={15} className="text-brand-strong" /> Free to join
              </span>
            </div>
            <p className="mt-6 text-xs text-ink-faint">
              Questions? Write to <Link href="mailto:support@durqo.com" className="font-semibold text-brand-strong">support@durqo.com</Link>.
            </p>
          </div>
        </Container>
      </section>
    </main>
  );
}
