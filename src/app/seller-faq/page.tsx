import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText, Mail } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import GroupedFaq from "@/components/GroupedFaq";
import WaysToBuy from "@/components/WaysToBuy";

// Sep 13, 2026: "When can I withdraw my earnings?" now ties payout
// eligibility to the buyer approving the transfer in the Transfer Room
// (live for every payment channel since Sep 12, 2026), matching migration
// 039's real payout-on-approval logic — see
// claude/asset-transfer-post-purchase-redirect-and-payout-release-
// addendum.md. Same-day follow-up: added two more FAQs walking through the
// actual per-item handover (mark In Progress, then Submitted) and what
// happens if the buyer reports an issue instead of approving (payout stays
// on hold, Durqo reviews — nothing releases automatically).
//
// Sep 13, 2026, third follow-up: per direct owner request, bolded the
// concrete Transfer Room actions (In Progress, Submitted, Received, Approve
// Transfer, Report an Issue) across every answer that mentions them, and
// added a new standalone "What exactly is the Transfer Room?" FAQ at the
// top of Fees & getting paid — sellers need the mechanism explained on its
// own, not only inferred from the payout-timing answer.
//
// Sep 11, 2026: new Seller FAQ page, built alongside /buyer-faq, /payments,
// /how-to-buy and /how-to-sell. Fee and payout answers are grounded in the
// same authoritative sources as /how-to-sell and /payments: src/lib/fees.ts
// for the 10%/7%/5% tiered schedule, and
// src/app/dashboard/seller/earnings/page.tsx + claude/payment-history-
// withdrawals-receipts-addendum.md for the real withdrawal methods, the
// per-method (not pooled) ৳50,000/day + ৳300,000/month caps on
// bKash/Rocket/Nagad, and the manual admin review flow — never described
// as instant or automatic.
export const metadata: Metadata = {
  title: "Seller FAQ | Durqo",
  description: "Answers to common questions about listing, selling and getting paid for a digital business on Durqo.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Seller FAQ | Durqo",
    description: "Answers to common questions about listing, selling and getting paid for a digital business on Durqo.",
    url: "https://www.durqo.com/seller-faq",
  },
  twitter: {
    card: "summary_large_image",
    title: "Seller FAQ | Durqo",
    description: "Answers to common questions about listing, selling and getting paid for a digital business on Durqo.",
  },
  alternates: { canonical: "https://www.durqo.com/seller-faq" },
};

function DashEyebrow({ children, onDark = false, center = false }: { children: React.ReactNode; onDark?: boolean; center?: boolean }) {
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

const FAQ_GROUPS = [
  {
    heading: "Getting started",
    items: [
      {
        question: "Is it free to list my business?",
        answer: "Yes. There's no upfront listing fee and no monthly subscription. Durqo only charges a success fee, and only once your business actually sells.",
      },
      {
        question: "How do I create a listing?",
        answer: "Sign up for a free seller account, then use “Add New Business” from your seller dashboard to build your listing.",
      },
      {
        question: "Can I list more than one business?",
        answer: "Yes, there's no limit on how many listings you can create.",
      },
    ],
  },
  {
    heading: "Listing review & trust badges",
    items: [
      {
        question: "How long does listing review take?",
        answer: "Every listing is reviewed by Durqo before it is published. Verification is not mandatory to publish; buyers see whatever has been verified. There's no fixed turnaround time, but we email you as soon as a decision is made.",
      },
      {
        question: "Can I save my listing and finish it later?",
        answer: "Yes. Press Save Draft at the bottom of Add New Business at any point. Everything you typed and every file you picked is kept, and the draft appears under My Listings with Continue editing, Preview and Delete. Preview shows the listing the way buyers will see it. You can delete a draft until you submit it; after that, only Durqo can remove the listing.",
      },
      {
        question: "Can I edit my listing after it's published?",
        answer: "Yes, at any time, from your My Listings page.",
      },
      {
        question: "How do I get my listing verified?",
        answer: "On your listing's edit page, the Get your listing verified card shows each check that applies to your business (business ownership, revenue if it earns income, traffic if it has traffic) as Verified or Not verified. Click a check to go to its options. The strongest option is to connect your source: Google Analytics, Google Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce. The numbers are then read automatically (read-only), updated every day and verified straight away. For a website, connecting Search Console also verifies business ownership at once when Google shows you as a verified owner of the site. You can also give support@durqo.com access, upload documents or screenshots, send a Loom screen recording, or ask for a live video call. Anything that isn't automatic is reviewed by Durqo's team. Either way, you get an email as soon as a check is verified. When every check that applies has passed, your listing shows a Verified listing badge.",
      },
      {
        question: "Can I change numbers that come from a connected account?",
        answer: "No. While an account is connected, the numbers read from it (for example Proof of Revenue months, Google Analytics or Search Console figures, or a YouTube channel's stats and top videos) are locked and update by themselves every day, so buyers see the real figures. If something looks wrong, refresh or connect again. If you disconnect, the last numbers stay and you can edit them again.",
      },
      {
        question: "What is the Business Passport?",
        answer: "Every listing has a public Business Passport: one page with what Durqo checked about the business, how and when, plus a dated timeline. It is built from Durqo's records only, so buyers can see what was checked. Only Durqo can hide a Passport.",
      },
      {
        question: "What is seller identity verification (KYC)?",
        answer: "An optional step where you upload an ID document from your dashboard. Once Durqo's team reviews and approves it, your profile shows a Verified badge. Getting the public badge is optional, but completing this same identity verification (KYC) is required before your very first withdrawal. See the Fees & getting paid section below.",
      },
      {
        question: "Which documents can I submit for identity verification (KYC)?",
        answer: "A Passport, National ID, Driving License or Birth Certificate. Choose one document type on the Verification page and upload a clear photo of it (front and back if applicable).",
      },
    ],
  },
  {
    heading: "Fees & getting paid",
    items: [
      {
        question: "How much does Durqo charge?",
        answer: (
          <>
            A tiered success fee based on your final sale price: 10% under $50,000, 7% from $50,000 to $250,000,
            and 5% above $250,000. It&rsquo;s deducted only when your business sells. See the full breakdown on the{" "}
            <Link href="/payments" className="font-semibold text-brand-strong hover:underline">
              Payment &amp; Withdrawal
            </Link>{" "}
            page.
          </>
        ),
      },
      {
        question: "How do I know a buyer has really paid?",
        answer:
          "An order appears in your Orders page only once the buyer's payment has been received and confirmed by Durqo. At that moment you get an email that your listing has sold and the Transfer Room opens. A buyer who only started checkout, or who tells you outside Durqo that they have paid, is not a paid order: never hand anything over until the order shows in your dashboard and the Transfer Room is open.",
      },
      {
        question: "What exactly is the Transfer Room?",
        answer: (
          <>
            It&rsquo;s the shared space, separate from checkout, where you actually hand a sold business over to
            its buyer. Every order gets one, also listed under <strong>Asset Transfers</strong> in your dashboard.
            You submit each asset there one at a time; once the buyer inspects everything and clicks{" "}
            <strong>Approve Transfer</strong>, the sale is final and your payout becomes eligible.
          </>
        ),
      },
      {
        question: "When can I withdraw my earnings?",
        answer:
          "Once the buyer approves the transfer, any required review is complete and your payout becomes eligible, you can request a withdrawal from your Earnings dashboard. Before your very first withdrawal specifically, you'll also need to have completed identity verification (KYC) from the Verification page. After that, every future withdrawal draws on the same approved verification. Durqo normally reviews and processes eligible payout requests within 3–5 business days. Your bank or payout provider may require additional time to credit the funds.",
      },
      {
        question: "What withdrawal methods can I use?",
        answer: (
          <>
            Bank Transfer, bKash, Rocket, Nagad, PayPal or Wise. bKash, Rocket and Nagad each have their own
            independent limit of ৳50,000 per day and ৳300,000 per month; the other methods have no such cap. See{" "}
            <Link href="/buy-and-sell-digital-businesses-in-bdt" className="font-semibold text-brand-strong hover:underline">
              Buy and Sell Digital Businesses in BDT
            </Link>{" "}
            for the exact BDT conversion rate applied to payouts.
          </>
        ),
      },
      {
        question: "Does my payout account name need to match my verified identity?",
        answer:
          "Yes. The account holder name you enter when requesting a withdrawal must match the legal name on your identity verification (KYC). Durqo's team checks this by hand as part of reviewing every payout request.",
      },
    ],
  },
  {
    heading: "Buyers & disputes",
    items: [
      {
        question: "Can buyers make me an offer?",
        answer: "Yes. Buyers can press Make an Offer on your listing. You can accept, make a counter-offer or decline, and each offer or counter-offer stays open for 72 hours. You need a verified ID to accept. After you accept, both of you accept the confidentiality terms (NDA) in a private deal room and sign a purchase agreement in your legal names; then the buyer has 7 days to pay that price with Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD), and Durqo holds the money until the handover is done. A buyer who pays your asking price directly doesn't need any of this. Your offers are under Offers in your seller dashboard.",
      },
      {
        question: "I already found a buyer myself. Can we still use Durqo?",
        answer: "Yes. Under Close a Deal in your seller dashboard, pick your live listing, enter the price you agreed and create a private link for that buyer (valid 14 days). When the buyer accepts, the normal Durqo path follows: ID checks, confidentiality terms, purchase agreement, payment held by Durqo, handover in the Transfer Room, and your payout after the buyer approves. The fee is the same as any Durqo sale.",
      },
      {
        question: "How do buyers ask me questions?",
        answer: "Three ways. When you build a listing, you can write your own Questions & Answers pairs that show up publicly with the listing. Buyers can also post a question in the listing's Comments section. You'll see it (and an unanswered-questions count) on your dashboard's Comments page, and your reply is public. For a private conversation, buyers can message you directly, and it stays in your dashboard inbox.",
      },
      {
        question: "How does handing over the assets actually work?",
        answer: (
          <>
            After a buyer pays, you&rsquo;re both taken to a shared <strong>Transfer Room</strong>. Hand over each
            asset one at a time (a domain, code, accounts, socials, whatever&rsquo;s included in the sale),
            marking it <strong>In Progress</strong>, then <strong>Submitted</strong> as you go. The buyer then
            inspects each item during their inspection window and marks it <strong>Received</strong>, then clicks{" "}
            <strong>Approve Transfer</strong> once everything&rsquo;s confirmed.
          </>
        ),
      },
      {
        question: "What happens if a buyer reports an issue instead of approving?",
        answer: (
          <>
            <strong>Nothing is released automatically.</strong> Your payout stays on hold while Durqo&rsquo;s team
            reviews the evidence and decides what happens next, the same way any other dispute is handled.
          </>
        ),
      },
      {
        question: "What if a buyer disputes a completed sale?",
        answer: (
          <>
            Disputes must be reported to Durqo within <strong>7 days</strong> of the transaction completing. Where a
            dispute can&rsquo;t be resolved directly between buyer and seller, Durqo will review the available
            evidence and help mediate a resolution.
          </>
        ),
      },
    ],
  },
];

export default function SellerFaqPage() {
  return (
    <main>
      <section className="relative overflow-hidden border-b border-rule bg-brand-strong py-16 sm:py-20 lg:py-20">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/10 blur-3xl"
          aria-hidden
        />
        <Container className="relative">
          <Inner>
            <div className="mx-auto max-w-[62ch] text-center">
              <DashEyebrow onDark center>
                Seller FAQ
              </DashEyebrow>
              <h1 className="text-4xl leading-[1.1] text-white sm:text-5xl">
                Your selling questions, <span className="text-brand">answered.</span>
              </h1>
              <p className="mx-auto mt-5 max-w-[52ch] text-lg leading-relaxed text-white/70">
                Everything you need to know about listing, selling and getting paid on Durqo.
              </p>
            </div>
          </Inner>
        </Container>
      </section>

      <WaysToBuy eyebrow="Three ways your business can sell" intro="A buyer can pay your asking price, send you an offer, or you can send a buyer you already know a private Close a Deal link. Here is what each one needs." />

      <section className="border-b border-rule py-14 sm:py-16">
        <Container>
          <Inner className="max-w-[760px]">
            <GroupedFaq groups={FAQ_GROUPS} />
          </Inner>
        </Container>
      </section>

      <section className="py-10 sm:py-12">
        <Container>
          <Inner>
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-brand-soft p-8 sm:p-10">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-paper-raised text-brand-strong">
                  <Mail size={20} />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-ink sm:text-2xl">Didn&rsquo;t find your answer?</h2>
                  <p className="mt-1 max-w-[46ch] text-sm text-ink-soft">
                    Our team typically replies within a few hours.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button href="/sell" size="lg">
                  <FileText size={16} />
                  List your business
                </Button>
                <Button href="/contact" variant="secondary" size="lg">
                  Contact support
                  <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          </Inner>
        </Container>
      </section>
    </main>
  );
}
