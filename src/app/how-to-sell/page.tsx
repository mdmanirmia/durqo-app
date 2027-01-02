import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import {
  ArrowRight,
  UserPlus,
  BadgeCheck,
  FileText,
  ClipboardCheck,
  MessageSquare,
  Handshake,
  Wallet,
  CheckCircle2,
  Ban,
  Tag,
  PackageCheck,
  Send,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import WaysToBuy from "@/components/WaysToBuy";

// Sep 13, 2026: split Step 6 into an explicit Transfer Room step + a
// payout-eligibility step, now that the Asset Transfer Room system is live
// for every payment channel (see
// claude/asset-transfer-room-feasibility-addendum.md and
// claude/asset-transfer-post-purchase-redirect-and-payout-release-addendum.md).
// The old copy just said "until you've transferred the agreed assets and
// the deal is confirmed complete" with no mechanism named; sellers now get
// the actual dashboard destination (Transfer Room / "Asset Transfers" nav
// item, TransferRoomView.tsx's real seller-side actions: mark each item In
// Progress then Submitted) and the real payout-release trigger — the buyer
// approving the transfer, not just "the deal closing" — per migration 039's
// payout-on-approval logic. Same-day follow-up: made explicit that a
// buyer's "report an issue" doesn't auto-release or auto-refund anything —
// the payout stays on hold until Durqo reviews it.
//
// Sep 13, 2026, second follow-up: per direct owner request, bolded the
// actual clickable/status actions inside Steps 06-07 (In Progress,
// Submitted, Received, Approve Transfer, Report an Issue) and added a
// dedicated "The Transfer Room" spotlight card right after the step list —
// mirrors the same callout added to /how-to-buy — since this is the
// mechanism that actually determines whether and when a seller gets paid,
// not just one step among eight.
//
// Sep 13, 2026, third follow-up: per direct owner feedback on a live
// screenshot ("design ta valo lagchene... graphics add koro"), rebuilt the
// spotlight card's plain bold-bulleted list as an actual step-flow diagram
// — icon-badge nodes connected by arrows, colored to match the real in-app
// status colors (gold for the in-progress In Progress/Submitted/Received
// states, brand green for the payout-triggering Approve Transfer step,
// danger red for the Report an Issue branch — see STAGE_LABEL /
// ITEM_STATUS_LABEL in
// src/app/dashboard/transfer/[orderId]/TransferRoomView.tsx) — mirrors the
// same diagram added to /how-to-buy, from the seller's side of the room.
//
// Sep 11, 2026: a step-by-step operational guide, distinct from /sell's own
// marketing/valuation-focused landing page (which stays untouched by this
// file). Where /sell pitches "why sell on Durqo" with a valuation CTA, this
// page answers "exactly what happens if I do" in more procedural detail —
// account, optional ID verification, the listing form, manual review,
// buyer messaging, the sale itself, and getting paid — then links back to
// /sell and /dashboard/seller/listings/new for the actual listing flow.
//
// Success fee tiers are imported from the single authoritative
// src/lib/fees.ts module (same as /sell and /terms) rather than
// hardcoded, so this page can never drift from the real 10%/7%/5% schedule.
// The payout section matches the real, live withdrawal system exactly:
// Bank Transfer/bKash/Rocket/Nagad/PayPal/Wise methods, the per-method
// ৳50,000/day + ৳300,000/month caps on bKash/Rocket/Nagad specifically
// (src/app/dashboard/seller/earnings/page.tsx, migrations 029-032), and the
// manual admin approve/reject/paid flow (dashboard/admin/actions.ts) —
// never described as instant or automatic.
export const metadata: Metadata = {
  title: "How to Sell a Business | Durqo",
  description: "A step-by-step guide to listing, selling and getting paid for your digital business on Durqo, from your first listing to your withdrawal.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "How to Sell a Business | Durqo",
    description: "A step-by-step guide to listing, selling and getting paid for your digital business on Durqo.",
    url: "https://www.durqo.com/how-to-sell",
  },
  twitter: {
    card: "summary_large_image",
    title: "How to Sell a Business | Durqo",
    description: "A step-by-step guide to listing, selling and getting paid for your digital business on Durqo.",
  },
  alternates: { canonical: "https://www.durqo.com/how-to-sell" },
};

function DashEyebrow({
  children,
  onDark = false,
  center = false,
}: {
  children: React.ReactNode;
  onDark?: boolean;
  center?: boolean;
}) {
  return (
    <p
      className={`mono mb-4 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-wider ${
        onDark ? "text-white/70" : "text-ink-soft"
      } ${center ? "justify-center" : ""}`}
    >
      <span className="h-px w-6 bg-brand" aria-hidden />
      {children}
    </p>
  );
}

function Inner({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1200px] ${className}`}>{children}</div>;
}

const STEPS = [
  {
    n: "01",
    icon: UserPlus,
    title: "Create your seller account",
    body: "Sign up with your email and confirm your account. It's free to join and free to list, with no upfront charge.",
  },
  {
    n: "02",
    icon: BadgeCheck,
    title: "Verify your identity (optional)",
    body: "Upload an ID document from your seller dashboard. Once Durqo's team reviews and approves it, your profile shows a Verified badge that buyers trust. The public badge is optional, but this same identity check is required before an accepted offer or a private Close a Deal sale goes ahead, and before your very first payout - see Step 08.",
  },
  {
    n: "03",
    icon: FileText,
    title: "Build your listing",
    body: "Add your business details, financials and story, then write a Questions & Answers section to answer common buyer questions upfront. Press Save Draft to finish later and Preview to see it as buyers will. Connect Google Analytics, Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce and your numbers are read automatically, updated daily and verified; or prove them with access for support@durqo.com, documents, a Loom recording or a live call.",
  },
  {
    n: "04",
    icon: ClipboardCheck,
    title: "Submit for review",
    body: "Every listing is reviewed by Durqo before it is published. Verification is not mandatory to publish; buyers see whatever has been verified. We'll email you as soon as a decision is made.",
  },
  {
    n: "05",
    icon: MessageSquare,
    title: "Talk with interested buyers",
    body: "Once published, your listing is visible to every buyer on Durqo, with its public Business Passport. Reply to public questions from your dashboard's Comments page, handle private messages in your inbox, and accept, counter or decline offers under Offers. Found a buyer yourself? Send them a private Close a Deal link. For an accepted offer or a Close a Deal sale, both sides verify their ID, accept the confidentiality terms (NDA) and sign a purchase agreement before the buyer pays; a buyer paying your asking price directly goes straight to payment.",
  },
  {
    n: "06",
    icon: Handshake,
    title: "Hand over the assets in your Transfer Room",
    body: (
      <>
        When a buyer purchases your listing, their payment is collected and held, and you&rsquo;re both taken to a
        shared <strong className="text-ink">Transfer Room</strong>, also listed under{" "}
        <strong className="text-ink">Asset Transfers</strong> in your dashboard. Mark each asset{" "}
        <strong className="text-ink">In Progress</strong>, then <strong className="text-ink">Submitted</strong> as
        you hand it over one by one. The buyer then has an inspection window to check everything before approving.
        Message them directly from the room if you need to.
      </>
    ),
  },
  {
    n: "07",
    icon: PackageCheck,
    title: "Get approved for payout",
    body: (
      <>
        Once the buyer marks every item <strong className="text-ink">Received</strong> and clicks{" "}
        <strong className="text-ink">Approve Transfer</strong>, the sale is confirmed complete and your payout
        becomes eligible. If they click <strong className="text-ink">Report an Issue</strong> instead, nothing is
        released automatically. Your payout stays on hold while Durqo&rsquo;s team reviews the evidence and
        decides what happens next.
      </>
    ),
  },
  {
    n: "08",
    icon: Wallet,
    title: "Request your payout",
    body: "Once your payout becomes eligible, request a withdrawal from your Earnings page. Before your very first request, you'll need to have completed the identity verification (KYC) from Step 03, and the account holder name you enter must match your verified legal name, which Durqo checks by hand before approving each payout. Durqo's applicable success fee is deducted according to the existing fee logic, and eligible payout requests are normally reviewed and processed within 3–5 business days.",
  },
] as const;

// Colors mirror the real Transfer Room's own status tones exactly (see
// STAGE_LABEL / ITEM_STATUS_LABEL in TransferRoomView.tsx): gold for the
// in-progress In Progress/Submitted/Received states, brand green for the
// payout-triggering Approve Transfer action.
const TRANSFER_FLOW = [
  {
    title: "You mark it In Progress, Submitted",
    body: "As you hand over each asset, one at a time.",
    icon: Send,
    badge: "bg-gold-soft text-[#92730F]",
  },
  {
    title: "Buyer inspects, marks it Received",
    body: "During their inspection window.",
    icon: Eye,
    badge: "bg-gold-soft text-[#92730F]",
  },
  {
    title: "Buyer clicks Approve Transfer",
    body: "The sale is final, and your payout becomes eligible.",
    icon: CheckCircle2,
    badge: "bg-brand text-white",
  },
] as const;

const PRICING_TIERS = SUCCESS_FEE_TIERS.map((t) => ({ label: t.label, percent: fmtRate(t.rate) }));

const PRICING_FOOTNOTES = [
  { icon: Tag, label: "$0 upfront listing fee" },
  { icon: Ban, label: "No monthly subscription" },
  { icon: CheckCircle2, label: "Charged only when sold" },
];

const PAYOUT_METHODS = ["Bank Transfer", "bKash", "Rocket", "Nagad", "PayPal", "Wise"];

export default function HowToSellPage() {
  return (
    <main>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-rule bg-brand-strong py-16 sm:py-20 lg:py-24">
        <div
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand/10 blur-3xl"
          aria-hidden
        />
        <Container className="relative">
          <Inner>
            <div className="mx-auto max-w-[62ch] text-center">
              <DashEyebrow onDark center>
                How to sell
              </DashEyebrow>
              <h1 className="text-4xl leading-[1.1] text-white sm:text-5xl">
                From listing to <span className="text-brand">payout</span>, step by step.
              </h1>
              <p className="mx-auto mt-5 max-w-[52ch] text-lg leading-relaxed text-white/70">
                Here&rsquo;s exactly what happens when you sell a digital business on Durqo: how listings are
                reviewed, how a sale closes, and how you get paid.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button href="/valuation" size="lg">
                  Get a free valuation
                  <ArrowRight size={16} />
                </Button>
                <Button href="/seller-faq" variant="on-dark" size="lg">
                  Read the Seller FAQ
                </Button>
              </div>
            </div>
          </Inner>
        </Container>
      </section>

      {/* STEPS */}
      <section className="border-b border-rule py-14 sm:py-16">
        <Container>
          <Inner>
            <div className="mx-auto mb-10 max-w-[62ch] text-center">
              <DashEyebrow center>The selling process</DashEyebrow>
              <h2 className="text-2xl sm:text-3xl">Eight steps, start to finish.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
                Nothing is charged until your business actually sells, and every listing goes through a real,
                manual review before it publishes. Curious what your business might be worth first? Get a{" "}
                <Link href="/valuation" className="font-semibold text-brand-strong hover:underline">
                  free valuation
                </Link>{" "}
                before you list.
              </p>
            </div>
            {/* Oct 5, 2026: was a single left-aligned vertical timeline that
                left the right half of the section empty on desktop; now a
                2-column card grid (same pattern as the Bangladesh selling
                guide's "How Durqo Works" fix), stacking to 1 column on mobile. */}
            <div className="grid gap-5 sm:grid-cols-2">
              {STEPS.map(({ n, icon: Icon, title, body }) => (
                <div
                  key={n}
                  data-reveal
                  className="flex gap-4 rounded-xl border border-rule bg-paper-raised p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-sm sm:p-6"
                >
                  <span className="mono grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-strong">
                    {n}
                  </span>
                  <div>
                    <div className="mb-1.5 flex items-center gap-2">
                      <Icon size={16} className="shrink-0 text-brand" />
                      <h4 className="text-base font-semibold text-ink">{title}</h4>
                    </div>
                    <p className="text-sm leading-relaxed text-ink-soft">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Inner>
        </Container>
      </section>

      {/* TRANSFER ROOM SPOTLIGHT — Sep 13, 2026: called out on its own,
          separate from the numbered steps, because it's the single most
          important mechanism on this page: it's what actually determines
          whether and when a seller gets paid, not the sale itself. */}
      <WaysToBuy eyebrow="Three ways your business can sell" intro="A buyer can pay your asking price, send you an offer, or you can send a buyer you already know a private Close a Deal link. Here is what each one needs." />

      <section className="border-b border-rule bg-brand-soft py-14 sm:py-16">
        <Container>
          <Inner>
            <div className="mx-auto max-w-[920px] rounded-2xl border border-rule bg-paper-raised p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-10 lg:p-12">
              <div className="mx-auto max-w-[620px] text-center">
                <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
                  <Handshake size={26} />
                </span>
                <DashEyebrow center>Where your payout actually gets earned</DashEyebrow>
                <h2 className="text-2xl font-semibold text-ink sm:text-3xl">The Transfer Room</h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                  Once a buyer pays, you don&rsquo;t just wait for a payout to appear. You and the buyer share a{" "}
                  <strong className="text-ink">Transfer Room</strong> where you hand over every asset in the open,
                  and what happens there is what decides your payout.
                </p>
              </div>

              {/* step-flow diagram — icon nodes connected by arrows, one
                  column per node on desktop, stacked on mobile */}
              <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-start sm:gap-2">
                {TRANSFER_FLOW.map((step, i) => (
                  <Fragment key={step.title}>
                    {i > 0 && (
                      <div className="hidden shrink-0 sm:flex sm:h-11 sm:items-center sm:justify-center">
                        <ArrowRight size={18} className="text-ink-faint" aria-hidden />
                      </div>
                    )}
                    <div className="flex items-start gap-4 sm:flex-col sm:items-center sm:gap-3 sm:text-center">
                      <span
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${step.badge}`}
                        aria-hidden
                      >
                        <step.icon size={18} />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink">{step.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-soft sm:mx-auto sm:max-w-[16ch]">
                          {step.body}
                        </p>
                      </div>
                    </div>
                  </Fragment>
                ))}
              </div>

              {/* alternate path — visually distinct (dashed border, danger
                  tone) from the happy path above */}
              <div className="mt-8 flex items-start gap-3 rounded-xl border border-dashed border-danger/40 bg-danger-soft p-4 sm:p-5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-raised text-danger">
                  <AlertTriangle size={16} />
                </span>
                <p className="text-sm leading-relaxed text-danger">
                  If the buyer clicks <strong>Report an Issue</strong> instead of approving, your payout stays on
                  hold, and nothing releases automatically until Durqo&rsquo;s team reviews the evidence.
                </p>
              </div>
            </div>
          </Inner>
        </Container>
      </section>

      {/* TIERED PRICING */}
      <section className="border-b border-rule bg-brand-strong py-14 text-center sm:py-16">
        <Container>
          <Inner>
            <DashEyebrow onDark center>
              What it costs
            </DashEyebrow>
            <h2 className="text-2xl text-white sm:text-3xl">One success fee, only when you sell.</h2>
            <p className="mx-auto mt-3 max-w-[52ch] text-[0.95rem] leading-relaxed text-white/65">
              Lower fees for larger sales: the applicable rate applies to your entire final sale price.
            </p>

            <div className="mx-auto mt-10 max-w-3xl overflow-hidden rounded-xl border border-white/10">
              <div className="grid grid-cols-1 divide-y divide-white/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {PRICING_TIERS.map(({ label, percent }) => (
                  <div key={label} className="flex flex-col items-center gap-1.5 px-6 py-8">
                    <p className="mono text-[0.68rem] font-semibold uppercase tracking-wider text-white/50">
                      {label}
                    </p>
                    <p className="mono text-4xl font-bold text-brand sm:text-5xl">{percent}</p>
                    <p className="text-xs text-white/60">Success fee</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              {PRICING_FOOTNOTES.map(({ icon: Icon, label }) => (
                <span key={label} className="flex items-center gap-2 text-sm text-white/75">
                  <Icon size={15} className="text-brand" />
                  {label}
                </span>
              ))}
            </div>
          </Inner>
        </Container>
      </section>

      {/* GETTING PAID */}
      <section className="border-b border-rule bg-paper-sunk py-14 sm:py-16">
        <Container>
          <Inner>
            <div className="grid gap-8 lg:grid-cols-[0.5fr_0.5fr] lg:gap-x-14">
              <div>
                <DashEyebrow>Getting paid</DashEyebrow>
                <h2 className="text-2xl sm:text-3xl">Withdraw your earnings, your way.</h2>
                <p className="mt-3 max-w-[54ch] text-sm leading-relaxed text-ink-soft">
                  Once a sale is complete, request a withdrawal from your seller dashboard. Identity verification
                  (KYC) is required before your very first withdrawal, and the account holder name you enter must
                  match your verified legal name, which Durqo checks by hand as part of reviewing every payout
                  request. bKash, Rocket and Nagad withdrawals are each capped at ৳50,000 per day and ৳300,000 per
                  month, based on that day&rsquo;s exchange rate. See{" "}
                  <Link href="/buy-and-sell-digital-businesses-in-bdt" className="font-semibold text-brand-strong hover:underline">
                    Buy and Sell Digital Businesses in BDT
                  </Link>{" "}
                  for the exact conversion rate applied to BDT payouts.
                </p>
                <p className="mt-2 max-w-[54ch] text-sm font-medium text-ink">Processing time: Normally 3–5 business days.</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {PAYOUT_METHODS.map((m) => (
                    <span
                      key={m}
                      className="rounded-full border border-rule-strong bg-paper-raised px-3 py-1.5 text-xs font-semibold text-ink-soft"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col justify-center gap-2 rounded-xl bg-brand-soft p-6">
                <Wallet size={20} className="text-brand-strong" />
                <h4 className="text-base font-semibold text-ink">Want the full breakdown?</h4>
                <p className="text-sm leading-relaxed text-ink-soft">
                  See exactly how buyer payments are held, how fees are calculated, and how each payout method
                  works.
                </p>
                <Button href="/payments" className="mt-2 min-h-11 self-start">
                  Payment &amp; Withdrawal guide
                </Button>
              </div>
            </div>
          </Inner>
        </Container>
      </section>

      {/* FINAL CTA */}
      <section className="py-10 sm:py-12">
        <Container>
          <Inner>
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-brand-soft p-8 sm:p-10">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-paper-raised text-brand-strong">
                  <FileText size={20} />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-ink sm:text-2xl">Ready to list your business?</h2>
                  <p className="mt-1 max-w-[46ch] text-sm text-ink-soft">
                    Start with a free valuation, then build your listing in minutes.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button href="/valuation" size="lg">
                  Get a free valuation
                  <ArrowRight size={16} />
                </Button>
                <Button href="/register?as=seller" variant="secondary" size="lg">
                  Create a seller account
                </Button>
              </div>
            </div>
          </Inner>
        </Container>
      </section>
    </main>
  );
}
