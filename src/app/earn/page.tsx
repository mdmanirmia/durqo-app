import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  Code2,
  Copy,
  FileCheck2,
  Handshake,
  Landmark,
  Link2,
  Lock,
  Megaphone,
  MessagesSquare,
  Share2,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PayoutMethodIcon from "@/components/ui/PayoutMethodIcon";
import EarnCalculator from "@/components/referrals/EarnCalculator";
import HomeFx from "@/components/home/HomeFx";
import MouseGlow from "@/components/home/MouseGlow";
import CountUp from "@/components/CountUp";
import { REFERRAL_MIN_WITHDRAWAL_USD, REFERRAL_RATE, REFERRAL_WINDOW_DAYS, REF_COOKIE_DAYS } from "@/lib/referral-config";
import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";

// Dec 21, 2026 (v5.2): hero headline "Refer once. Earn for 2 years." with a 25% chip
// (user picked it over "Share Durqo. Earn 25%.").
// Dec 21, 2026 (v4): badge removed, motion (reveal, tilt, mouse glow,
// count-up, shine), FAQ section, richer cards. v3 notes follow.
// Dec 21, 2026 (v3): premium /earn page. Dark hero with an illustrated
// Refer & Earn dashboard, payout strip, interactive earnings calculator,
// "why your referrals trust Durqo", audience cards, at-a-glance band,
// collapsible rules and a closing band. Every number comes from
// referral-config / fees so the page can't drift from the real program.
export const metadata: Metadata = {
  title: "Refer & Earn | Durqo",
  description: `Refer once, earn for ${Math.round(REFERRAL_WINDOW_DAYS / 365)} years: ${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee on every deal you bring. Free to join. Get paid to Bank Transfer, PayPal, Wise, bKash, Rocket or Nagad.`,
  alternates: { canonical: "/earn" },
  robots: { index: true, follow: true },
  // Dec 21, 2026: own share image (public/og/durqo-earn.jpg, 1200x630) so
  // links to /earn on Facebook, WhatsApp, LinkedIn and X show the Refer &
  // Earn card instead of the homepage image.
  openGraph: {
    type: "website",
    siteName: "Durqo",
    url: "/earn",
    title: "Refer once. Earn for 2 years. | Durqo Refer & Earn",
    description: `Earn ${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee on every deal you bring. Free to join.`,
    images: [
      {
        url: "/og/durqo-earn.jpg",
        width: 1200,
        height: 630,
        alt: "Durqo Refer & Earn: refer once, earn for 2 years, 25% of Durqo's fee on every deal you bring",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Refer once. Earn for 2 years. | Durqo Refer & Earn",
    description: `Earn ${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee on every deal you bring. Free to join.`,
    images: ["/og/durqo-earn.jpg"],
  },
};

const pct = Math.round(REFERRAL_RATE * 100);
const years = Math.round(REFERRAL_WINDOW_DAYS / 365);

const PAYOUTS = [
  { id: "bank_transfer", label: "Bank Transfer" },
  { id: "paypal", label: "PayPal" },
  { id: "wise", label: "Wise" },
  { id: "bkash", label: "bKash" },
  { id: "rocket", label: "Rocket" },
  { id: "nagad", label: "Nagad" },
];

const STEPS = [
  { icon: Link2, title: "Get your link", text: "Open Refer & Earn in your dashboard. Your personal link is ready the moment you sign up." },
  { icon: Share2, title: "Share it", text: `Post it in groups, send it to clients or add it to your videos. A click is remembered for ${REF_COOKIE_DAYS} days.` },
  { icon: Handshake, title: "They make a deal", text: `Your referral buys or sells an online business on Durqo, any time in the next ${years} years.` },
  { icon: Wallet, title: "You get paid", text: `${pct}% of Durqo's fee lands in your balance when the deal completes. Withdraw from $${REFERRAL_MIN_WITHDRAWAL_USD}.` },
];

const JOURNEY = [
  { icon: FileCheck2, title: "Reviewed listing", text: "Every listing is checked by the Durqo team before it goes live.", hi: false },
  { icon: Lock, title: "Protected payment", text: "The buyer pays and Durqo holds it until they approve the transfer.", hi: false },
  { icon: MessagesSquare, title: "Guided handover", text: "The Transfer Room walks buyer and seller through it, step by step.", hi: false },
  { icon: BadgeCheck, title: "Verified payout", text: "Sellers verify their identity before they can be paid out.", hi: false },
  { icon: Wallet, title: "You earn", text: `${Math.round(REFERRAL_RATE * 100)}% of Durqo's fee lands in your balance.`, hi: true },
];

const AUDIENCE = [
  {
    icon: Users,
    title: "Community admins",
    text: "Run a group where people buy and sell websites, pages or channels? Point serious deals to a safer place.",
    ideas: ["Pin your link in the group", "Reply to buy and sell posts"],
  },
  {
    icon: Megaphone,
    title: "Creators",
    text: "Make content about freelancing, blogging, e-commerce or online income? Your audience already wants this.",
    ideas: ["Add it to video descriptions", "Mention it in a tutorial"],
  },
  {
    icon: Code2,
    title: "Developers & agencies",
    text: "Clients often want to sell a site you built, or buy one you can run for them. Send them to Durqo.",
    ideas: ["Share it at project handover", "Add it to your proposals"],
  },
];

const GLANCE = [
  { value: `${pct}%`, label: "of Durqo\u2019s fee" },
  { value: `${REF_COOKIE_DAYS} days`, label: "to sign up after a click" },
  { value: `${years} years`, label: "of earnings per referral" },
  { value: `$${REFERRAL_MIN_WITHDRAWAL_USD}`, label: "minimum withdrawal" },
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
      "Any completed purchase or sale by someone you referred, whether they are the buyer or the seller. If you referred both sides of a deal, you earn on both.",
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



const FAQ = [
  {
    q: "Do I need to buy or sell anything to join?",
    a: "No. Every Durqo account, buyer or seller, gets a referral link for free. You only need an account to share it.",
  },
  {
    q: "Can I refer people from any country?",
    a: "Yes. Durqo is a global marketplace, so referrals count wherever the buyer or seller is based.",
  },
  {
    q: "Is there a limit to what I can earn?",
    a: "No. There is no cap on how many people you refer or how much commission you earn.",
  },
  {
    q: "When can I withdraw?",
    a: `A commission becomes available when the buyer approves the transfer. Once you have $${REFERRAL_MIN_WITHDRAWAL_USD} or more and a verified identity, you can withdraw.`,
  },
];

const GRID_BG = {
  backgroundImage:
    "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
  backgroundSize: "56px 56px",
  maskImage: "radial-gradient(ellipse 80% 70% at 50% 30%, #000 40%, transparent 100%)",
  WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 50% 30%, #000 40%, transparent 100%)",
} as const;

function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`text-xs font-bold uppercase tracking-[0.18em] ${dark ? "text-emerald-300" : "text-brand"}`}>{children}</div>
  );
}

// Dec 21, 2026: left-aligned split section header (title left, short text
// right, hairline under), replacing the big centred headers the user
// found empty-looking.
function SplitHeader({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="grid gap-4 border-b border-rule pb-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-12" data-reveal>
      <div>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-3 text-[30px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-[40px]">{title}</h2>
      </div>
      <p className="text-left text-base leading-relaxed text-ink-soft sm:text-lg lg:pb-1.5">{text}</p>
    </div>
  );
}

export default function EarnPage() {
  return (
    <main className="overflow-x-clip bg-paper">
      {/* ---------- Hero ---------- */}
      <HomeFx />
      <section className="relative overflow-hidden bg-brand-strong">
        <MouseGlow />
        <div className="pointer-events-none absolute inset-0" style={GRID_BG} aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" aria-hidden />
        <div className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand/20 blur-[120px]" aria-hidden />
        <div className="pointer-events-none absolute right-[8%] top-1/2 h-[520px] w-[520px] -translate-y-1/2 rounded-full bg-emerald-400/[0.13] blur-[130px]" aria-hidden />
        <Container>
          <div className="relative grid gap-16 py-16 sm:py-24 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-14 lg:py-28">
            <div className="dq-enter">
              <h1 className="text-[35px] font-extrabold leading-[1.06] tracking-[-0.035em] text-white min-[400px]:text-[40px] sm:text-[66px]">
                Refer once.
                <br /> <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">Earn for 2 years.</span>
              </h1>
              <div className="mt-7 inline-flex items-center gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.07] py-2 pl-2 pr-4 backdrop-blur">
                <span className="mono rounded-xl bg-emerald-300 px-2.5 py-1 text-lg font-extrabold text-brand-strong">{pct}%</span>
                <span className="text-sm font-semibold text-white/85">of Durqo&rsquo;s fee on every deal you bring</span>
              </div>
              <p className="mt-6 max-w-[44ch] text-left text-base leading-relaxed text-white/60 sm:text-[17px]">
                Introduce Durqo to people who want to buy or sell a website, app, YouTube channel or online store. When they close a deal, you get paid.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Button href="/dashboard/referrals" size="lg" className="dq-shine w-full justify-center shadow-[0_14px_34px_-10px_rgba(16,185,129,0.75)] sm:w-auto">
                  Get your referral link
                  <ArrowRight size={16} />
                </Button>
                <Link
                  href="#calculator"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto"
                >
                  Estimate your earnings
                </Link>
              </div>
              <ul className="mt-10 flex flex-wrap items-center gap-y-3 border-t border-white/10 pt-6 text-sm text-white/60">
                {["Free to join", "Paid in USD or taka", `${years} years per referral`].map((t, i) => (
                  <li key={t} className={`flex items-center gap-2 pr-5 ${i > 0 ? "sm:border-l sm:border-white/10 sm:pl-5" : ""}`}>
                    <BadgeCheck size={16} className="text-emerald-300" /> {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Illustrated earnings card */}
            <div className="dq-enter relative mx-auto w-full max-w-[520px] lg:mr-0" style={{ ["--d" as string]: "150ms" }}>
              <div className="absolute -inset-px rounded-[30px] bg-gradient-to-b from-emerald-300/50 via-white/10 to-white/0" aria-hidden />
              <div data-tilt className="dq-tilt relative overflow-hidden rounded-[30px] border border-white/10 bg-gradient-to-b from-[#132238] to-[#0E1A2C] p-6 shadow-[0_50px_120px_-40px_rgba(0,0,0,0.85)] sm:p-8">
                <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl" aria-hidden />
                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-300/10 text-emerald-300">
                      <Wallet size={17} />
                    </span>
                    <span className="text-sm font-semibold text-white/80">Your referral earnings</span>
                  </div>
                  <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">Example</span>
                </div>

                <div className="relative mt-7 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <div className="mono text-[44px] font-extrabold leading-none tracking-tight text-white sm:text-[52px]">
                      $162<span className="text-white/40">.50</span>
                    </div>
                    <div className="mt-2.5 text-[13px] text-white/45">12 people joined &middot; 3 deals</div>
                  </div>
                  <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-300/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
                    <ArrowRight size={12} className="-rotate-45" /> +$100.00 this month
                  </span>
                </div>

                <div className="relative mt-7">
                  <div className="pointer-events-none absolute inset-x-0 top-0 flex h-32 flex-col justify-between" aria-hidden>
                    {[0, 1, 2].map((k) => (
                      <span key={k} className="h-px w-full border-t border-dashed border-white/[0.07]" />
                    ))}
                  </div>
                  <div className="relative flex h-32 items-end gap-2.5 sm:gap-3" aria-hidden>
                    {[14, 24, 20, 38, 55, 92].map((h, i) => (
                      <span
                        key={i}
                        className={`flex-1 origin-bottom rounded-t-lg ${i === 5 ? "bg-gradient-to-t from-brand to-emerald-300 shadow-[0_0_30px_-4px_rgba(52,211,153,0.6)]" : "bg-white/[0.09]"}`}
                        style={{ height: `${h}%`, animation: `dq-bar 0.9s cubic-bezier(0.2,0.7,0.2,1) ${400 + i * 90}ms both` }}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex gap-2.5 text-center text-[11px] text-white/35 sm:gap-3" aria-hidden>
                    {["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                      <span key={m} className={`flex-1 ${i === 5 ? "font-semibold text-emerald-300" : ""}`}>{m}</span>
                    ))}
                  </div>
                </div>

                <div className="relative mt-6 divide-y divide-white/[0.07] border-t border-white/[0.07]">
                  {[
                    { t: "App sold for $4,000", c: "+$100.00", s: "Your referral sold" },
                    { t: "Website sold for $2,500", c: "+$62.50", s: "Your referral sold" },
                  ].map((r) => (
                    <div key={r.t} className="flex items-center justify-between py-3.5">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-white/85">{r.t}</div>
                        <div className="text-[11px] text-white/40">{r.s}</div>
                      </div>
                      <div className="mono text-sm font-bold text-emerald-300">{r.c}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="dq-float absolute -right-5 -top-7 z-10 hidden items-center gap-2.5 rounded-2xl border border-white/10 bg-white px-3.5 py-2.5 shadow-[0_20px_40px_-16px_rgba(0,0,0,0.6)] sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-soft text-brand-hover">
                  <UserPlus size={15} />
                </span>
                <div>
                  <div className="text-xs font-bold text-ink">New referral joined</div>
                  <div className="text-[11px] text-ink-faint">via your link</div>
                </div>
              </div>

              <div className="dq-float-alt absolute -bottom-12 -left-10 z-10 hidden w-[290px] rounded-2xl border border-white/10 bg-white p-3.5 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.65)] sm:block">
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-faint">Your referral link</div>
                <div className="mt-2 flex items-center gap-2 rounded-xl bg-paper-sunk p-1.5 pl-3">
                  <span className="mono min-w-0 flex-1 truncate text-[13px] text-ink">durqo.com/?ref=yourname</span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-bold text-white">
                    <Copy size={12} /> Copy
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ---------- Payout strip ---------- */}
      <section className="border-b border-rule bg-paper">
        <Container>
          <div className="flex flex-col items-center gap-4 py-6 lg:flex-row lg:justify-between">
            <div>
              <div className="text-sm font-bold text-ink">Withdraw your earnings to</div>
              <div className="mt-0.5 text-xs text-ink-faint">Paid within 3 to 5 business days</div>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              {PAYOUTS.map((m) => (
                <div key={m.id} className="flex items-center gap-2 rounded-full border border-rule bg-paper px-3.5 py-1.5">
                  <PayoutMethodIcon method={m.id} size={12} />
                  <span className="text-sm font-semibold text-ink">{m.label}</span>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="bg-paper-raised py-16 sm:py-24">
        <Container>
          <SplitHeader
            eyebrow="How it works"
            title="Four steps to your first payout"
            text="No forms to fill and no approval to wait for. Your link is ready the moment you have a Durqo account."
          />
          <ol className="relative mt-8 grid gap-3 sm:mt-10 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
            <div className="pointer-events-none absolute left-[12%] right-[12%] top-[44px] hidden h-px bg-gradient-to-r from-transparent via-brand/40 to-transparent lg:block" aria-hidden />
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li
                key={title}
                data-reveal
                style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}
                className="group relative overflow-hidden rounded-3xl border border-rule bg-paper p-5 shadow-[0_1px_0_rgba(11,19,36,0.04)] transition-all duration-300 hover:-translate-y-1 hover:border-brand/40 hover:shadow-[0_28px_60px_-30px_rgba(11,19,36,0.4)]"
              >
                <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-brand to-teal-300 transition-transform duration-500 group-hover:scale-x-100" aria-hidden />
                <div className="flex items-center justify-between">
                  <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-brand-strong text-emerald-300 shadow-[0_10px_24px_-10px_rgba(11,19,36,0.6)]">
                    <Icon size={20} />
                  </span>
                  <span className="mono text-3xl font-extrabold text-rule-strong/70 sm:text-4xl transition-colors group-hover:text-brand/40">0{i + 1}</span>
                </div>
                <div className="mt-4 text-lg font-bold text-ink sm:mt-6">{title}</div>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ---------- Calculator ---------- */}
      <section id="calculator" className="scroll-mt-20 overflow-hidden border-y border-brand/15 bg-gradient-to-br from-brand-soft via-[#EEFBF5] to-paper-sunk py-16 sm:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-16">
            <div>
              <Eyebrow>What you can earn</Eyebrow>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-[44px] sm:leading-[1.1]">Bigger deals, bigger commissions</h2>
              <p className="mt-4 text-lg leading-relaxed text-ink-soft">
                Durqo charges a success fee only when a business sells. You receive {pct}% of it, on the buyer&rsquo;s side and the seller&rsquo;s side if you referred both.
              </p>
              <div className="mt-8 overflow-hidden rounded-2xl border border-rule bg-paper-raised">
                <div className="grid grid-cols-3 border-b border-rule bg-paper-sunk/60 px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">
                  <span>Sale price</span>
                  <span className="text-center">Durqo&rsquo;s fee</span>
                  <span className="text-right">You earn</span>
                </div>
                {SUCCESS_FEE_TIERS.map((t) => (
                  <div key={t.id} className="grid grid-cols-3 items-center border-b border-rule px-5 py-3.5 text-sm last:border-b-0">
                    <span className="font-medium text-ink">{t.label.replace("–", "to")}</span>
                    <span className="mono text-center text-ink-soft">{fmtRate(t.rate)}</span>
                    <span className="mono text-right font-bold text-brand-hover">{+(t.rate * REFERRAL_RATE * 100).toFixed(2)}% of price</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative" data-reveal>
              <div className="pointer-events-none absolute -inset-8 rounded-[40px] bg-gradient-to-br from-brand/25 via-teal-200/10 to-transparent blur-2xl" aria-hidden />
              <div className="relative">
                <EarnCalculator />
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ---------- Why referrals trust Durqo ---------- */}
      <section className="bg-paper-raised py-16 sm:py-24">
        <Container>
          <SplitHeader
            eyebrow="Easy to recommend"
            title="A marketplace you can put your name behind"
            text="The people you refer get a safe, guided way to buy or sell. That makes your link easy to share and easy to trust."
          />
          <div className="relative mt-8 overflow-hidden rounded-[28px] bg-brand-strong px-5 py-8 shadow-[0_40px_90px_-45px_rgba(11,19,36,0.8)] sm:mt-10 sm:px-10 sm:py-12" data-reveal>
            <div className="pointer-events-none absolute inset-0 opacity-80" style={GRID_BG} aria-hidden />
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/25 blur-[90px]" aria-hidden />
            <div className="pointer-events-none absolute -bottom-28 left-1/4 h-64 w-64 rounded-full bg-emerald-400/10 blur-[90px]" aria-hidden />
            <div className="relative flex items-center justify-between gap-4">
              <div className="text-sm font-bold text-white sm:text-base">How every deal on Durqo works</div>
              <Link href="/how-to-buy" className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:underline sm:text-sm">
                Learn more <ArrowRight size={14} />
              </Link>
            </div>
            <ol className="relative mt-8 grid gap-0 lg:grid-cols-5 lg:gap-5">
              <div className="pointer-events-none absolute left-[10%] right-[10%] top-6 hidden h-px bg-gradient-to-r from-white/10 via-emerald-300/40 to-emerald-300/80 lg:block" aria-hidden />
              {JOURNEY.map(({ icon: Icon, title, text, hi }, i) => (
                <li key={title} className="relative flex gap-4 pb-7 last:pb-0 lg:flex-col lg:items-center lg:gap-0 lg:pb-0 lg:text-center">
                  {i < JOURNEY.length - 1 && <span className="absolute bottom-0 left-6 top-12 w-px bg-white/10 lg:hidden" aria-hidden />}
                  <span
                    className={`relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-[6px] ring-brand-strong ${
                      hi ? "bg-gradient-to-br from-brand to-teal-400 text-white shadow-[0_12px_28px_-8px_rgba(16,185,129,0.8)]" : "border border-white/10 bg-[#16233A] text-emerald-300"
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                  <div className="lg:mt-5">
                    <div className="mono text-[11px] font-bold text-white/35">STEP {i + 1}</div>
                    <div className={`mt-1 text-base font-bold ${hi ? "text-emerald-300" : "text-white"}`}>{title}</div>
                    <p className="mt-1.5 text-left text-sm leading-relaxed text-white/55 lg:text-center">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      {/* ---------- At a glance ---------- */}
      <section className="relative overflow-hidden bg-brand-strong py-14">
        <div className="pointer-events-none absolute inset-0" style={GRID_BG} aria-hidden />
        <Container>
          <div className="relative grid grid-cols-2 gap-y-8 lg:grid-cols-4 lg:divide-x lg:divide-white/10">
            {GLANCE.map((g) => (
              <div key={g.label} className="text-center">
                <div className="mono bg-gradient-to-b from-white to-emerald-200 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-5xl">
                  <CountUp value={g.value} />
                </div>
                <div className="mt-2 text-sm text-white/55">{g.label}</div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ---------- Who it's for ---------- */}
      <section className="py-16 sm:py-24">
        <Container>
          <SplitHeader
            eyebrow="Who it's for"
            title="Made for people with a network"
            text="If the people around you buy or sell websites, apps or channels, your link is worth sharing."
          />
          <div className="mt-8 grid gap-5 sm:mt-10 lg:grid-cols-3">
            {AUDIENCE.map(({ icon: Icon, title, text, ideas }, i) => (
              <div
                key={title}
                data-reveal
                style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}
                className="flex flex-col overflow-hidden rounded-3xl border border-rule bg-paper-raised transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_60px_-30px_rgba(11,19,36,0.45)]"
              >
                <div className="relative overflow-hidden bg-brand-strong px-6 py-6">
                  <div className="pointer-events-none absolute inset-0 opacity-70" style={GRID_BG} aria-hidden />
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/30 blur-2xl" aria-hidden />
                  <span className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-emerald-300">
                    <Icon size={19} />
                  </span>
                  <div className="relative mt-4 text-xl font-bold text-white">{title}</div>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="mb-5 text-sm leading-relaxed text-ink-soft">{text}</p>
                  <ul className="mt-auto space-y-2 border-t border-rule pt-5">
                    {ideas.map((it) => (
                      <li key={it} className="flex items-center gap-2.5 text-sm font-medium text-ink">
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-soft text-brand-hover">
                          <ArrowRight size={11} />
                        </span>
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ---------- FAQ + rules ---------- */}
      <section id="rules" className="border-t border-rule bg-paper-raised py-16 sm:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
            <div>
              <Eyebrow>Good to know</Eyebrow>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-[44px] sm:leading-[1.1]">Questions, answered</h2>
              <dl className="mt-8 divide-y divide-rule border-y border-rule">
                {FAQ.map((f, i) => (
                  <div key={f.q} className="py-5" data-reveal style={{ ["--reveal-delay" as string]: `${i * 70}ms` }}>
                    <dt className="flex items-start gap-3 text-base font-bold text-ink">
                      <span className="mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand-soft text-[11px] font-bold text-brand-hover">
                        {i + 1}
                      </span>
                      {f.q}
                    </dt>
                    <dd className="mt-2 pl-9 text-left text-sm leading-relaxed text-ink-soft">{f.a}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-rule bg-paper px-4 py-3.5">
                <ShieldCheck size={18} className="shrink-0 text-brand" />
                <span className="text-sm text-ink-soft">
                  Still have a question?{" "}
                  <Link href="mailto:support@durqo.com" className="font-semibold text-ink hover:underline">
                    support@durqo.com
                  </Link>
                </span>
              </div>
            </div>
            <div>
              <div className="mb-4 flex items-center justify-between">
                <div className="text-sm font-bold uppercase tracking-[0.14em] text-ink-faint">Program rules</div>
                <span className="text-xs text-ink-faint">Tap to expand</span>
              </div>
              <div className="space-y-3">
                {RULES.map((r, i) => (
                  <details key={r.title} className="group rounded-2xl border border-rule bg-paper transition-shadow open:bg-paper-raised open:shadow-[0_18px_40px_-28px_rgba(11,19,36,0.4)]" open={i === 0}>
                    <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-bold text-ink">{r.title}</div>
                        <div className="mt-0.5 text-sm text-ink-faint">{r.summary}</div>
                      </div>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-sunk text-ink-soft transition-transform group-open:rotate-180">
                        <ChevronDown size={16} />
                      </span>
                    </summary>
                    <ul className="space-y-2.5 border-t border-rule px-5 py-5 text-sm leading-relaxed text-ink-soft sm:px-6">
                      {r.items.map((it) => (
                        <li key={it} className="flex gap-3">
                          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ---------- Closing ---------- */}
      <section className="py-16 sm:py-24">
        <Container>
          <div className="relative overflow-hidden rounded-[32px] bg-brand-strong px-5 py-12 sm:px-14 sm:py-16">
            <div className="pointer-events-none absolute inset-0" style={GRID_BG} aria-hidden />
            <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand/25 blur-[100px]" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-emerald-400/20 blur-[100px]" aria-hidden />
            <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div>
                <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-[44px] sm:leading-[1.1]">Your link is waiting</h2>
                <p className="mt-4 max-w-[44ch] text-lg leading-relaxed text-white/65">
                  Create a free account or log in, copy your link and start earning {pct}% of Durqo&rsquo;s fee on every deal you bring.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button href="/dashboard/referrals" size="lg" className="dq-shine w-full justify-center shadow-[0_12px_30px_-10px_rgba(16,185,129,0.7)] sm:w-auto">
                    Get your referral link
                    <ArrowRight size={16} />
                  </Button>
                  <Link
                    href="/register"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto"
                  >
                    Create a free account
                  </Link>
                </div>
              </div>
              <div className="min-w-0 rounded-3xl border border-white/10 bg-white/[0.05] p-5 backdrop-blur sm:p-6">
                <div className="mb-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] p-2 pl-4">
                  <span className="mono min-w-0 flex-1 truncate text-sm text-white/75">durqo.com/?ref=yourname</span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-white">
                    <Copy size={12} /> Copy
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white">
                    <Landmark size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">Withdraw your way</div>
                    <div className="text-xs text-white/50">From ${REFERRAL_MIN_WITHDRAWAL_USD}, after identity verification</div>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PAYOUTS.map((m) => (
                    <div key={m.id} className="rounded-xl bg-white/[0.06] px-2 py-2.5 text-center text-xs font-semibold text-white/85">
                      {m.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
