import type { Metadata } from "next";
import { Fragment } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  FileSignature,
  Link2,
  Lock,
  ShoppingCart,
  Tag,
} from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import GroupedFaq from "@/components/GroupedFaq";
import WaysToBuy from "@/components/WaysToBuy";

// 30 Dec 2026: one page that explains Buy Now, Make an Offer and Close a
// Deal side by side (owner asked for these to be "clearly highlighted and
// explained separately"). Rules and numbers come from the code; see the
// header comment in src/components/WaysToBuy.tsx.

export const metadata: Metadata = {
  title: "Buy Now, Make an Offer or Close a Deal: How to Buy on Durqo | Durqo",
  description:
    "The three ways to buy an online business on Durqo, side by side: Buy Now at the asking price, Make an Offer, or Close a Deal with a private link. What each needs and how long it takes.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Buy Now, Make an Offer or Close a Deal on Durqo",
    description: "The three ways to buy an online business on Durqo, and what each one needs.",
    url: "https://www.durqo.com/ways-to-buy",
  },
  alternates: { canonical: "https://www.durqo.com/ways-to-buy" },
};

const JUMPS = [
  { href: "#buy-now", icon: ShoppingCart, label: "Buy Now" },
  { href: "#make-an-offer", icon: Tag, label: "Make an Offer" },
  { href: "#close-a-deal", icon: Link2, label: "Close a Deal" },
];

const CHOOSE = [
  {
    q: "The price is fine for me.",
    a: "Buy Now",
    href: "#buy-now",
    body: "Pay the asking price straight away. No ID, NDA or agreement needed.",
  },
  {
    q: "I'd like to pay less, or ask about the price.",
    a: "Make an Offer",
    href: "#make-an-offer",
    body: "Send your price. The seller accepts, counters or declines within 72 hours.",
  },
  {
    q: "The seller and I already agreed a price.",
    a: "Close a Deal",
    href: "#close-a-deal",
    body: "Ask the seller to send you a private Close a Deal link with that price.",
  },
];

const DEAL_ROOM = [
  {
    icon: BadgeCheck,
    title: "1. Verify ID",
    body: "Both buyer and seller verify their government ID with Durqo, once. Your real legal name goes on the papers.",
  },
  {
    icon: Lock,
    title: "2. Accept the NDA",
    body: "In the private Deal Room, both accept the confidentiality terms. Then private files can be shared.",
  },
  {
    icon: FileSignature,
    title: "3. Sign the agreement",
    body: "Both type their legal name to sign the purchase agreement: the price, the assets, the handover and what happens if something goes wrong.",
  },
  {
    icon: CreditCard,
    title: "4. Pay",
    body: "The buyer pays Durqo at the agreed price. The Transfer Room opens for the handover.",
  },
];

const FAQ_GROUPS = [
  {
    heading: "Buy Now",
    items: [
      {
        question: "Do I need to verify my ID to use Buy Now?",
        answer:
          "No. Buy Now at the asking price needs only a free Durqo account. Durqo may ask for your ID only if its automatic risk check flags the payment.",
      },
      {
        question: "Which payment methods can I use?",
        answer: "The same three in every way of buying: Stripe (USD), SSLCommerz (BDT, for buyers in Bangladesh) or Escrow.com (USD). Escrow.com sets its own minimum fee, so it may not be offered for lower prices.",
      },
    ],
  },
  {
    heading: "Make an Offer",
    items: [
      {
        question: "What happens after I send an offer?",
        answer:
          "The seller has 72 hours to accept, counter or decline. A counter-offer is also open for 72 hours, and you can accept, counter again or walk away. You can withdraw your own offer while it is open.",
      },
      {
        question: "Why do I need ID, an NDA and an agreement for an offer?",
        answer:
          "Because the price is agreed privately between you and the seller, both of you confirm who you are, keep the private details confidential and put the agreed terms in writing. That protects both sides if anything goes wrong later.",
      },
      {
        question: "How long do I have to pay?",
        answer: "7 days from the moment the offer is accepted. After that the accepted offer expires.",
      },
    ],
  },
  {
    heading: "Close a Deal",
    items: [
      {
        question: "Who can send a Close a Deal link?",
        answer:
          "The seller, from their dashboard, for one of their live listings. They choose the price and can add a note and the buyer's email.",
      },
      {
        question: "How long does the link work?",
        answer: "14 days. Once you accept it, you have 14 days to verify, sign and pay.",
      },
      {
        question: "Is a private deal still protected?",
        answer:
          "Yes. You pay Durqo, not the seller. The seller hands over in the Transfer Room, you have 7 days to check, and the seller is paid only after you approve.",
      },
    ],
  },
];

export default function WaysToBuyPage() {
  return (
    <main>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-rule bg-brand-strong py-16 sm:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/10 blur-3xl" aria-hidden />
        <Container className="relative">
          <div className="mx-auto max-w-[62ch] text-center">
            <p className="mono mb-4 flex items-center justify-center gap-2.5 text-center text-xs font-semibold uppercase tracking-wider text-white/70">
              <span className="h-px w-6 bg-brand" aria-hidden />
              Ways to buy
              <span className="h-px w-6 bg-brand" aria-hidden />
            </p>
            <h1 className="text-4xl leading-[1.1] text-white sm:text-5xl">
              Three ways to buy. <span className="text-brand">One safe handover.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[54ch] text-center text-lg leading-relaxed text-white/70">
              Pay the asking price, suggest your own, or finish a deal you already agreed. Here is what each one
              needs, side by side.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {JUMPS.map(({ href, icon: Icon, label }) => (
                <a
                  key={href}
                  href={href}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <Icon size={15} />
                  {label}
                </a>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* WHICH ONE */}
      <section className="border-b border-rule py-12 sm:py-14">
        <Container>
          <div className="mx-auto max-w-[1000px]">
            <h2 className="mb-6 text-center text-2xl font-semibold text-ink">Which one is for me?</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {CHOOSE.map((c) => (
                <a
                  key={c.a}
                  href={c.href}
                  className="group flex flex-col rounded-xl border border-rule bg-paper-raised p-5 transition hover:border-brand hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]"
                >
                  <span className="text-sm italic text-ink-soft">&ldquo;{c.q}&rdquo;</span>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-lg font-semibold text-ink">
                    {c.a}
                    <ArrowRight size={16} className="text-brand transition group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-1 text-sm leading-relaxed text-ink-soft">{c.body}</span>
                </a>
              ))}
            </div>
          </div>
        </Container>
      </section>

      <WaysToBuy showPageLink={false} />

      {/* DEAL ROOM */}
      <section className="border-b border-rule bg-sky-soft py-14 sm:py-16">
        <Container>
          <div className="mx-auto max-w-[1000px]">
            <div className="mx-auto mb-10 max-w-[60ch] text-center">
              <p className="mono mb-4 text-center text-xs font-semibold uppercase tracking-wider text-ink-soft">
                Make an Offer and Close a Deal only
              </p>
              <h2 className="text-2xl font-semibold text-ink sm:text-3xl">What happens in the private Deal Room</h2>
              <p className="mt-3 text-center text-[0.95rem] leading-relaxed text-ink-soft">
                When the price is agreed privately, these four steps come before payment. Buy Now skips all of
                them.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] sm:items-start sm:gap-2">
              {DEAL_ROOM.map((s, i) => (
                <Fragment key={s.title}>
                  {i > 0 && (
                    <div className="hidden sm:flex sm:h-12 sm:items-center sm:justify-center">
                      <ArrowRight size={18} className="text-ink-faint" aria-hidden />
                    </div>
                  )}
                  <div className="flex items-start gap-4 rounded-xl bg-paper-raised p-4 sm:flex-col sm:items-center sm:bg-transparent sm:p-0 sm:text-center">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky text-white">
                      <s.icon size={20} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{s.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-soft sm:text-center">{s.body}</p>
                    </div>
                  </div>
                </Fragment>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section className="border-b border-rule py-14 sm:py-16">
        <Container>
          <div className="mx-auto max-w-[900px]">
            <h2 className="mb-8 text-center text-2xl font-semibold text-ink sm:text-3xl">Questions about each way</h2>
            <GroupedFaq groups={FAQ_GROUPS} />
          </div>
        </Container>
      </section>

      {/* CTA */}
      <section className="py-10 sm:py-12">
        <Container>
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-6 rounded-2xl bg-brand-soft p-8 sm:p-10">
            <div>
              <h2 className="text-xl font-semibold text-ink sm:text-2xl">Found a business you like?</h2>
              <p className="mt-1 max-w-[46ch] text-sm text-ink-soft">
                Open the listing and choose Buy Now or Make an Offer. Sellers can send a Close a Deal link from
                their dashboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button href="/buy" size="lg">
                Browse listings
                <ArrowRight size={16} />
              </Button>
              <Button href="/how-to-buy" variant="secondary" size="lg">
                Full buying guide
              </Button>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
