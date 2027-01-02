import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import GroupedFaq from "@/components/GroupedFaq";
import WaysToBuy from "@/components/WaysToBuy";

// Sep 13, 2026: "What happens right after I pay?" and "Is my payment held
// securely?" now name the real Transfer Room / Approve Transfer mechanism
// (live for every payment channel since Sep 12, 2026) instead of the vague
// "seller begins transferring... confirmed complete" placeholder — see
// claude/asset-transfer-room-feasibility-addendum.md. Same-day follow-up:
// added two more FAQs walking through the actual per-item handover
// (seller marks Submitted, buyer marks Received) and what happens if the
// buyer reports an issue instead of approving (payment stays held, Durqo
// reviews — nothing releases automatically), matching TransferRoomView.tsx's
// real buyer/seller actions.
//
// Sep 13, 2026, second follow-up: per direct owner request, bolded the
// concrete Transfer Room actions (Submitted, Received, Approve Transfer,
// Report an Issue) across every answer that mentions them, and added a new
// standalone "What exactly is the Transfer Room?" FAQ at the top of Paying
// & protection — the mechanism itself, not just the outcome, needed its own
// clear answer rather than only appearing inside other questions.
//
// Sep 11, 2026: new Buyer FAQ page, built alongside /seller-faq, /payments,
// /how-to-buy and /how-to-sell. Every answer below is grounded in real,
// live functionality rather than aspirational copy — see /payments's own
// top-of-file comment for the fuller accuracy trail on payment methods,
// escrow terminology, and the $2,000 deposit-cap behavior, which this page
// intentionally keeps brief and links out to rather than duplicating in
// full. The dispute/refund answer mirrors /terms Section 06
// ("Cancellations, Refunds & Disputes") verbatim in substance: refunds
// only for confirmed fraud/misrepresentation/breach, a 7-day reporting
// window, and Durqo mediating without owning the payment rail's own
// dispute process.
export const metadata: Metadata = {
  title: "Buyer FAQ | Durqo",
  description: "Answers to common questions about browsing, buying and paying for a digital business on Durqo.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Buyer FAQ | Durqo",
    description: "Answers to common questions about browsing, buying and paying for a digital business on Durqo.",
    url: "https://www.durqo.com/buyer-faq",
  },
  twitter: {
    card: "summary_large_image",
    title: "Buyer FAQ | Durqo",
    description: "Answers to common questions about browsing, buying and paying for a digital business on Durqo.",
  },
  alternates: { canonical: "https://www.durqo.com/buyer-faq" },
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
        question: "Do I need an account to browse listings?",
        answer: "No. Anyone can browse and view listing details, but you'll need a free buyer account to message a seller or make a purchase.",
      },
      {
        question: "Is it free to use Durqo as a buyer?",
        answer: "Yes. Browsing, messaging sellers and creating an account are all free. Only sellers pay a fee, and only once a sale completes.",
      },
      {
        question: "Do I need to be in Bangladesh to buy?",
        answer: (
          <>
            No. Card payments (Stripe) and Escrow.com are available to buyers anywhere. The bKash/Rocket/Nagad/Bank
            option is specifically for buyers paying in Bangladeshi Taka. See the{" "}
            <Link href="/payments" className="font-semibold text-brand-strong hover:underline">
              Payment &amp; Withdrawal
            </Link>{" "}
            page for details, or{" "}
            <Link href="/buy-and-sell-digital-businesses-in-bdt" className="font-semibold text-brand-strong hover:underline">
              Buy and Sell Digital Businesses in BDT
            </Link>{" "}
            for the full BDT walkthrough.
          </>
        ),
      },
    ],
  },
  {
    heading: "Listings & trust badges",
    items: [
      {
        question: "What does “Reviewed by Durqo” mean?",
        answer: "Every listing is reviewed by Durqo before it is published. Verification is not mandatory to publish; buyers see whatever has been verified.",
      },
      {
        question: "What does a “Verified listing” badge mean?",
        answer: "Every check that applies to that business has passed: Durqo's listing review, business ownership, revenue when the business earns income (a business Durqo confirmed as pre-revenue has no revenue to check), and traffic when it has traffic (always for websites). The listing's Verification panel shows how each check was done (a connected source such as Google Analytics, Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce, or Durqo's own review of access, documents, a screen recording or a live call), the date and the months covered.",
      },
      {
        question: "What does “Connected” mean on a listing's numbers?",
        answer: "The seller connected the account read-only, so the numbers come straight from the provider (for example Google Analytics, Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce). They are updated every day, and the seller can't change them while the account is connected.",
      },
      {
        question: "What is the Business Passport?",
        answer: "Every listing has a public Business Passport: one page with what Durqo checked about the business, how and when, plus a dated timeline, built from Durqo's records only. Open it from the listing page.",
      },
      {
        question: "What does a “Verified” seller badge mean?",
        answer: "That seller submitted an identity document which Durqo's team reviewed and approved.",
      },
      {
        question: "Can I make an offer?",
        answer: "Yes. Press Make an Offer on the listing and enter a price below the asking price. The seller can accept, counter or decline, and you can counter back or withdraw. Each offer stays open for 72 hours. If it's accepted, you have 7 days to pay that price. Before you pay, both of you verify your ID, accept the confidentiality terms (NDA) in a private deal room and sign a purchase agreement in your legal names. Then pay with Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD). Durqo holds the money until the handover is done. You can also save a listing to your Wishlist and get an email when its price drops or it sells.",
      },
      {
        question: "Can I get an email when new businesses are listed?",
        answer: "Yes. Durqo sends one email a day when new listings are approved, if you ticked the box at sign-up or switched it on under Account settings > Email updates. You choose which businesses it shows (categories, budget, earning businesses only), and every email has an unsubscribe link.",
      },
      {
        question: "Can I ask the seller questions before buying?",
        answer: "Yes, three ways. Many listings already answer common questions in their own Questions & Answers section, written by the seller. You can also post a question in the Comments section on the listing page, and the seller is notified and replies there publicly. Or message the seller directly for a private conversation, which stays in your dashboard inbox.",
      },
    ],
  },
  {
    heading: "Paying & protection",
    items: [
      {
        question: "What payment methods can I use?",
        answer: (
          <>
            Card via Stripe, bKash/Rocket/Nagad/Bank via SSLCommerz (for Bangladeshi buyers), or Escrow.com for
            extra protection on a single purchase. Full details are on the{" "}
            <Link href="/payments" className="font-semibold text-brand-strong hover:underline">
              Payment &amp; Withdrawal
            </Link>{" "}
            page.
          </>
        ),
      },
      {
        question: "What exactly is the Transfer Room?",
        answer: (
          <>
            It&rsquo;s the shared space, separate from the payment screen, where your purchase actually gets
            handed over. Every order gets one, also listed under <strong>Asset Transfers</strong> in your dashboard.
            The seller submits each asset there one at a time, you inspect and mark it{" "}
            <strong>Received</strong>, and clicking <strong>Approve Transfer</strong> is what actually completes the
            sale and releases your payment.
          </>
        ),
      },
      {
        question: "Is my payment held securely?",
        answer: (
          <>
            Yes. For card and SSLCommerz purchases, Durqo holds your payment until you click{" "}
            <strong>Approve Transfer</strong> in your <strong>Transfer Room</strong>. Choosing Escrow.com holds your
            full payment with that independent, licensed escrow company instead.
          </>
        ),
      },
      {
        question: "Will I ever be asked to verify my identity as a buyer?",
        answer:
          "Not when you buy at the asking price. Yes, for offers and private deals: to accept or pay an offer, open a deal room or accept a Close a Deal link, both the buyer and the seller need a verified ID (the purchase agreement uses legal names). For other purchases, Durqo may ask a buyer to complete identity or funds verification when it's required by the selected payment provider, the size of the transaction, or Durqo's own risk review. If this applies to your order, you'll see a request on your Orders page with instructions to upload documents, and the order's payout is held until it's reviewed.",
      },
      {
        question: "What happens right after I pay?",
        answer: (
          <>
            You&rsquo;re taken straight to your order&rsquo;s <strong>Transfer Room</strong>, also listed under{" "}
            <strong>Asset Transfers</strong> in your dashboard. As the seller hands over each asset, mark it{" "}
            <strong>Received</strong>, then click <strong>Approve Transfer</strong> once everything matches what was
            agreed to complete the sale.
          </>
        ),
      },
    ],
  },
  {
    heading: "After you buy",
    items: [
      {
        question: "Where can I see my order history and receipts?",
        answer: "Your buyer dashboard's Orders page lists every purchase, with a printable receipt for each.",
      },
      {
        question: "How does the seller actually hand things over?",
        answer: (
          <>
            One asset at a time, inside your <strong>Transfer Room</strong>. The seller marks each item{" "}
            <strong>Submitted</strong> as they transfer it (a domain, code, accounts, socials, whatever&rsquo;s
            included in the sale). You inspect each one as it arrives and mark it <strong>Received</strong>, then
            click <strong>Approve Transfer</strong> once everything matches what was agreed.
          </>
        ),
      },
      {
        question: "What if an item doesn't match what was agreed?",
        answer: (
          <>
            During your inspection window, click <strong>Report an Issue</strong> in the Transfer Room instead of
            approving. <strong>Your payment stays held</strong>, and nothing is released to the seller automatically.
            Durqo&rsquo;s team reviews the evidence before deciding what happens next.
          </>
        ),
      },
      {
        question: "What if something goes wrong with my purchase?",
        answer: (
          <>
            Contact support@durqo.com as soon as possible. Disputes must be reported within{" "}
            <strong>7 days</strong> of the transaction completing. Refunds are granted for confirmed fraud, material
            misrepresentation, or a seller&rsquo;s breach of the agreed terms; where a dispute can&rsquo;t be
            resolved directly with the seller, Durqo will review the evidence and help mediate.
          </>
        ),
      },
      {
        question: "Can I cancel an order before I pay?",
        answer:
          "Yes. Nothing is charged until you complete checkout, so you can simply leave the payment page or press Cancel order in your Orders page. A checkout that isn't paid is closed automatically after 3 days (10 days for Escrow.com, because bank wires take longer), and the business stays available, so you can start again any time.",
      },
    ],
  },
];

export default function BuyerFaqPage() {
  return (
    <main>
      <section className="relative overflow-hidden border-b border-rule bg-brand-strong py-16 sm:py-20 lg:py-20">
        <div
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand/10 blur-3xl"
          aria-hidden
        />
        <Container className="relative">
          <Inner>
            <div className="mx-auto max-w-[62ch] text-center">
              <DashEyebrow onDark center>
                Buyer FAQ
              </DashEyebrow>
              <h1 className="text-4xl leading-[1.1] text-white sm:text-5xl">
                Your buying questions, <span className="text-brand">answered.</span>
              </h1>
              <p className="mx-auto mt-5 max-w-[52ch] text-lg leading-relaxed text-white/70">
                Everything you need to know before browsing, messaging a seller, or making a purchase on Durqo.
              </p>
            </div>
          </Inner>
        </Container>
      </section>

      <WaysToBuy />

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
                <Button href="/buy" size="lg">
                  Browse listings
                  <ArrowRight size={16} />
                </Button>
                <Button href="/contact" variant="secondary" size="lg">
                  Contact support
                </Button>
              </div>
            </div>
          </Inner>
        </Container>
      </section>
    </main>
  );
}
