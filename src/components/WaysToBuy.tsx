import Link from "next/link";
import Container from "@/components/ui/Container";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  FileSignature,
  Handshake,
  Link2,
  Lock,
  Minus,
  PackageCheck,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Award,
  Wallet,
} from "lucide-react";

// 30 Dec 2026 (owner: "offer, deal, direct buy ei gulo toh clearly dekhina…
// sundor kore highlight kore… alada kore bujhiye clear korte hobe").
// One shared block that explains the three ways a sale happens on Durqo,
// side by side, with the same requirement rows on every card so the
// differences line up. Used on /ways-to-buy (the full page), /how-to-buy,
// /how-to-sell, /payments, /buyer-faq and /seller-faq.
//
// Every rule below comes from the code, not from marketing:
//   Buy Now: no ID/NDA/agreement (api/checkout, sslcommerz/init, escrow init).
//            Admin may ask for ID on an order the risk check flags.
//   Offer:   src/lib/offers.ts OFFER_HOURS 72, PAY_DAYS 7, MIN_OFFER_USD 10;
//            accept needs ID (actions/offers.ts); NDA needs both IDs
//            (deal-room); agreement needs both NDAs; checkout checks all
//            (offer-checkout.server.ts). Escrow.com refuses offers.
//   Close a Deal: src/lib/deal-invite.ts INVITE_DAYS 14, INVITE_PAY_DAYS 14;
//            accept needs buyer ID (actions/deal-invites.ts), then it is an
//            accepted offer and follows the same Deal Room rules.
// If any of those change, change this file in the same commit.

type Need = { yes: boolean; text: string };

type Way = {
  key: string;
  icon: typeof ShoppingCart;
  name: string;
  tagline: string;
  starts: string;
  best: string;
  tone: { bar: string; badge: string; chip: string; num: string };
  steps: string[];
  needs: { id: Need; sellerId: Need; nda: Need; agreement: Need };
  time: string;
  pay: string;
};

const WAYS: Way[] = [
  {
    key: "buy-now",
    icon: ShoppingCart,
    name: "Buy Now",
    tagline: "Pay the asking price.",
    starts: "You, on the listing page",
    best: "You are happy with the price shown.",
    tone: {
      bar: "bg-brand",
      badge: "bg-brand-soft text-brand-strong",
      chip: "bg-brand-soft text-ink",
      num: "bg-brand text-white",
    },
    steps: [
      "Press Buy Now on the listing.",
      "Pay in USD with Stripe or Escrow.com, or in BDT with SSLCommerz (for buyers in Bangladesh).",
      "The Transfer Room opens and the seller hands over each asset.",
    ],
    needs: {
      id: { yes: false, text: "Not needed" },
      sellerId: { yes: false, text: "Only before payout" },
      nda: { yes: false, text: "Not needed" },
      agreement: { yes: false, text: "Not needed" },
    },
    time: "No waiting. Pay when you are ready.",
    pay: "Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD)",
  },
  {
    key: "make-an-offer",
    icon: Tag,
    name: "Make an Offer",
    tagline: "Suggest your own price.",
    starts: "You, with Make an Offer on the listing",
    best: "You want to talk about the price first.",
    tone: {
      bar: "bg-sky",
      badge: "bg-sky-soft text-sky",
      chip: "bg-sky-soft text-ink",
      num: "bg-sky text-white",
    },
    steps: [
      "Send an offer. The seller can accept, counter or decline.",
      "When the price is agreed, both verify ID, accept the confidentiality terms (NDA) in a private Deal Room and sign the purchase agreement.",
      "Pay within 7 days with Stripe, SSLCommerz or Escrow.com. Then the Transfer Room opens.",
    ],
    needs: {
      id: { yes: true, text: "Required" },
      sellerId: { yes: true, text: "Required" },
      nda: { yes: true, text: "Required" },
      agreement: { yes: true, text: "Required" },
    },
    time: "Each offer is open 72 hours. 7 days to pay once agreed.",
    pay: "Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD)",
  },
  {
    key: "close-a-deal",
    icon: Link2,
    name: "Close a Deal",
    tagline: "A private link from the seller.",
    starts: "The seller, from their dashboard",
    best: "You and the seller already agreed a price elsewhere.",
    tone: {
      bar: "bg-gold",
      badge: "bg-gold-soft text-gold",
      chip: "bg-gold-soft text-ink",
      num: "bg-gold text-white",
    },
    steps: [
      "The seller sends you a private link with the agreed price.",
      "Open it, verify your ID and accept. The private Deal Room opens.",
      "Both accept the NDA and sign the purchase agreement, then you pay.",
    ],
    needs: {
      id: { yes: true, text: "Required" },
      sellerId: { yes: true, text: "Required" },
      nda: { yes: true, text: "Required" },
      agreement: { yes: true, text: "Required" },
    },
    time: "The link works 14 days. 14 days to pay once accepted.",
    pay: "Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD)",
  },
];

const ROWS: { key: keyof Way["needs"]; icon: typeof BadgeCheck; label: string }[] = [
  { key: "id", icon: BadgeCheck, label: "Buyer's ID" },
  { key: "sellerId", icon: BadgeCheck, label: "Seller's ID" },
  { key: "nda", icon: Lock, label: "Confidentiality terms (NDA)" },
  { key: "agreement", icon: FileSignature, label: "Signed purchase agreement" },
];

const SAME_FOR_ALL = [
  { icon: Wallet, text: "Your money is held by Durqo (or Escrow.com) until you approve the handover." },
  { icon: PackageCheck, text: "The seller hands over every asset in the Transfer Room. You get 7 days to check." },
  { icon: ShieldCheck, text: "Something wrong? Report an issue and the seller is not paid while Durqo reviews it." },
  { icon: Award, text: "When the sale completes, both sides get a Certificate of Transfer." },
];

function NeedCell({ need }: { need: Need }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${need.yes ? "text-ink" : "text-ink-soft"}`}>
      <span
        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
          need.yes ? "bg-ink text-white" : "border border-rule-strong text-ink-faint"
        }`}
        aria-hidden
      >
        {need.yes ? <Check size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}
      </span>
      {need.text}
    </span>
  );
}

export default function WaysToBuy({
  eyebrow = "Three ways to buy",
  title = "Buy Now, Make an Offer or Close a Deal",
  intro = "Every sale on Durqo happens in one of these three ways. Buy Now is the quickest. Offers and private deals need a few more steps, because the price is agreed between buyer and seller.",
  showPageLink = true,
  className = "border-b border-rule bg-paper-sunk py-14 sm:py-16",
}: {
  eyebrow?: string;
  title?: string;
  intro?: string;
  showPageLink?: boolean;
  className?: string;
}) {
  return (
    <section id="ways-to-buy" className={`scroll-mt-24 ${className}`}>
      <Container>
      <div className="mx-auto max-w-[1200px]">
        <div className="mx-auto mb-10 max-w-[64ch] text-center">
          <p className="mono mb-4 flex items-center justify-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">
            <span className="h-px w-6 bg-brand" aria-hidden />
            {eyebrow}
            <span className="h-px w-6 bg-brand" aria-hidden />
          </p>
          <h2 className="text-2xl font-semibold text-ink sm:text-3xl">{title}</h2>
          <p className="mx-auto mt-3 text-center text-[0.95rem] leading-relaxed text-ink-soft">{intro}</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {WAYS.map((w) => (
            <article
              key={w.key}
              id={w.key}
              className="relative flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.05),0_8px_24px_-12px_rgba(15,23,42,0.12)]"
            >
              <span className={`h-1.5 w-full ${w.tone.bar}`} aria-hidden />
              <div className="flex flex-1 flex-col p-6 sm:p-7">
                <div className="flex items-center gap-3.5">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${w.tone.badge}`}>
                    <w.icon size={22} />
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold text-ink">{w.name}</h3>
                    <p className="text-sm text-ink-soft">{w.tagline}</p>
                  </div>
                </div>

                <dl className="mt-5 grid gap-2 rounded-xl bg-paper-sunk p-4 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-[5.5rem] shrink-0 font-semibold text-ink">Who starts</dt>
                    <dd className="text-ink-soft">{w.starts}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-[5.5rem] shrink-0 font-semibold text-ink">Best when</dt>
                    <dd className="text-ink-soft">{w.best}</dd>
                  </div>
                </dl>

                <ol className="mt-5 flex flex-col gap-3">
                  {w.steps.map((s, i) => (
                    <li key={s} className="flex gap-3 text-sm leading-relaxed text-ink">
                      <span className={`mono grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${w.tone.num}`}>
                        {i + 1}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>

                <div className="mt-6 border-t border-rule pt-5">
                  <p className="mono mb-3 text-[0.7rem] font-semibold uppercase tracking-wider text-ink-faint">
                    What you need
                  </p>
                  <ul className="flex flex-col gap-2.5">
                    {ROWS.map((r) => (
                      <li key={r.key} className="flex items-center justify-between gap-3">
                        <span className="text-sm text-ink-soft">{r.label}</span>
                        <NeedCell need={w.needs[r.key]} />
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto grid gap-2 pt-5 text-sm">
                  <p className={`rounded-lg px-3 py-2 ${w.tone.chip}`}>
                    <strong className="font-semibold">Time: </strong>
                    {w.time}
                  </p>
                  <p className="rounded-lg bg-paper-sunk px-3 py-2 text-ink-soft">
                    <strong className="font-semibold text-ink">Pay by: </strong>
                    {w.pay}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>

        <p className="mx-auto mt-5 max-w-[80ch] text-center text-xs leading-relaxed text-ink-faint">
          Buy Now: if Durqo&rsquo;s automatic risk check flags a payment, Durqo may ask the buyer to verify their ID
          before the sale goes ahead. SSLCommerz is the payment gateway for buyers in Bangladesh.
        </p>

        <div className="mt-10 rounded-2xl border border-rule bg-paper-raised p-6 sm:p-8">
          <div className="mb-5 flex items-center justify-center gap-2.5 text-center">
            <Handshake size={18} className="text-brand" aria-hidden />
            <h3 className="text-base font-semibold text-ink sm:text-lg">The same in all three ways</h3>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SAME_FOR_ALL.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                  <Icon size={16} />
                </span>
                <span className="text-sm leading-relaxed text-ink-soft">{text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-center text-sm text-ink-soft">
            Sellers: whichever way you sell, you verify your ID once before your first payout.
          </p>
        </div>

        {showPageLink && (
          <div className="mt-8 text-center">
            <Link
              href="/ways-to-buy"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong hover:underline"
            >
              See all three explained in detail
              <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </div>
      </Container>
    </section>
  );
}
