import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import TermsToc from "./TermsToc";
import { SUCCESS_FEE_TIERS, SUCCESS_FEE_RANGE_LABEL, computeSuccessFee, fmtRate } from "@/lib/fees";
import { fmtUSD } from "@/lib/format";

// Sep 6, 2026 Terms-page rebuild — see claude/build-plan-and-decisions.md and
// this session's own audit for the full trail. Two things changed here that
// are worth a reader's attention:
//
// 1. The fee table now matches the 10% / 7% / 5% schedule already used
//    consistently on /sell, the homepage's seller panel, and the /contact
//    FAQ (imported from the single shared src/lib/fees.ts module — see that
//    file's own comment for the two prior audits that flagged this
//    conflict and left it unresolved). The OLD 10%/8%/5%/3% table is gone.
// 2. Every "Escrow Provider" / held-in-escrow claim has been removed. The
//    codebase has no independent escrow integration anywhere (Stripe
//    Checkout pays straight into Durqo's own Stripe balance; seller payout
//    is a manual admin step — see build-plan-and-decisions.md, "Payments /
//    Escrow / Withdrawals"). The site owner explicitly confirmed (Sep 6,
//    2026) that this page should describe today's real flow rather than a
//    provider that doesn't exist yet. Same reasoning removed the old "3%
//    card processing fee" line — no such charge exists anywhere in the
//    checkout code.
//
// Effective date was bumped to today because these are substantive
// corrections to what the Terms actually say, not a cosmetic redesign —
// flagged in the implementation report for the owner/legal sign-off this
// kind of change should still get before it's treated as final.
//
// Update — Sep 11, 2026: the Sep 6 rebuild above correctly described what
// was true at the time (no escrow provider, no local Bangladeshi rails,
// no seller payout system), but the Platform has since shipped all three.
// This page was re-checked against the current codebase and updated so it
// again describes only what is genuinely live:
// 1. Escrow.com (src/lib/escrow.ts, src/components/BuyNowButton.tsx) is a
//    real, live, third-party escrow integration as of Sep 10, 2026 — a
//    "Buy Now — Escrow.com" option sits alongside Stripe and SSLCommerz on
//    every listing. The former "Planned transaction flow" (an escrow flow
//    described only in the future tense) is replaced with a live section
//    describing how Escrow.com actually works. Stripe and SSLCommerz are
//    still NOT escrow — Durqo holds those funds directly, exactly as
//    before — only Escrow.com is a genuine independent escrow provider.
// 2. SSLCommerz (bKash/Rocket/Nagad/bank, in BDT) has been a live Buyer
//    payment option since Sep 9, 2026. The former "Planned local payment
//    methods for Bangladesh" section (written as future-tense, Buyer-side
//    only) is replaced with a live description covering both Buyer
//    payment (SSLCommerz) and Seller payout (see next point).
// 3. The former "Planned alternative Success Fee payment" section
//    described Sellers paying their Success Fee directly through Stripe or
//    SSLCommerz — that mechanism was never built. What actually shipped
//    (supabase/migrations 028-033, src/app/dashboard/seller/earnings) is a
//    manual-review withdrawal system: the Success Fee is deducted
//    automatically from a Seller's proceeds when they request a payout via
//    Bank Transfer, bKash, Rocket, Nagad, PayPal, or Wise, with bKash/
//    Rocket/Nagad each independently capped at ৳50,000/day and ৳300,000/
//    month. This section now describes that real mechanism instead.
// 4. Section 6's "Once escrow is available" subsection is now updated to
//    describe how disputes work now that Escrow.com is actually available,
//    instead of describing a hypothetical future state.
// Same discipline as the Sep 6 rebuild: nothing here is upgraded to "live"
// wording unless it's actually been integrated and verified in production,
// and this remains a substantive correction warranting the owner's/a
// lawyer's review before being treated as fully final.
//
// Update — Sep 13, 2026: the Asset Transfer Room system (live for every
// payment channel since Sep 12, 2026) replaces the old one-line "until the
// Seller has transferred the agreed assets and the Buyer has confirmed
// receipt" placeholder with a real described mechanism — see
// claude/asset-transfer-room-feasibility-addendum.md and
// claude/asset-transfer-post-purchase-redirect-and-payout-release-
// addendum.md. Section 4.2 (Buyers) now describes the Buyer's real actions
// (mark received, approve, or report an issue), Section 5 has a new "The
// Transfer Room" subsection naming the real flow, and Section 6's
// finality/dispute language now ties "final" to the Buyer approving the
// transfer rather than a generic "confirmed receipt." Same discipline as
// every other update on this page: describes only what's genuinely live,
// and still warrants the owner's/a lawyer's review before being treated as
// final. (The site's "Buy Now — Pay Later" button, a zero-payment internal
// test tool, is deliberately not mentioned anywhere in these Terms — see
// its own code comments in BuyNowButton.tsx.)
//
// Same-day follow-up (Sep 11, 2026): the merchant asked to remove the
// $2,000 online-deposit cap for Stripe card payments specifically — Stripe
// now always charges the Buyer's full purchase price in one payment
// (src/app/api/checkout/route.ts), same as Escrow.com. The cap remains in
// place for SSLCommerz only (Bangladeshi Taka payments), since Durqo still
// needs to coordinate a large BDT remainder by email — see
// src/lib/payment-terms.ts's own updated comment. The "How payment works
// today" footnote below was corrected to describe this split by rail
// instead of lumping Stripe and SSLCommerz together.
const EFFECTIVE_DATE = "January 2, 2027";

export const metadata: Metadata = {
  title: "Terms of Service | Durqo",
  description: "Read the terms and conditions governing the use of the Durqo digital-business marketplace.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Terms of Service | Durqo",
    description: "Read the terms and conditions governing the use of the Durqo digital-business marketplace.",
    url: "https://www.durqo.com/terms",
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Service | Durqo",
    description: "Read the terms and conditions governing the use of the Durqo digital-business marketplace.",
  },
  alternates: { canonical: "https://www.durqo.com/terms" },
};

const SECTIONS = [
  { id: "acceptance", num: "01", title: "Acceptance of These Terms" },
  { id: "definitions", num: "02", title: "Definitions" },
  { id: "eligibility", num: "03", title: "Eligibility & Account Registration" },
  { id: "buying-selling", num: "04", title: "The Buying and Selling Process" },
  { id: "verification", num: "05", title: "Verification, Connected Accounts & Business Passport" },
  { id: "payment-fees", num: "06", title: "Payment & Success Fee" },
  { id: "disputes", num: "07", title: "Cancellations, Refunds & Disputes" },
  { id: "conduct", num: "08", title: "Prohibited Conduct" },
  { id: "ip", num: "09", title: "Intellectual Property" },
  { id: "liability", num: "10", title: "Disclaimers & Limitation of Liability" },
  { id: "indemnification", num: "11", title: "Indemnification" },
  { id: "termination", num: "12", title: "Suspension & Termination" },
  { id: "changes", num: "13", title: "Changes to These Terms" },
  { id: "governing-law", num: "14", title: "Governing Law & Contact" },
] as const;

function Section({
  id,
  num,
  title,
  children,
}: {
  id: string;
  num: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-rule pt-10 first:border-t-0 first:pt-0">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="mono text-xs font-semibold text-brand-strong">{num}</span>
        <h2 className="text-xl sm:text-2xl">{title}</h2>
      </div>
      <div className="flex max-w-[70ch] flex-col gap-3.5 text-left leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-2 text-sm font-semibold uppercase tracking-wide text-ink">{children}</h3>;
}

function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-rule-strong">
      {items.map((item, i) => (
        <li key={i} className="text-left">
          {item}
        </li>
      ))}
    </ul>
  );
}

// Renders the same three tiers computeSuccessFee() applies — desktop gets a
// real semantic <table>, mobile stacks each tier as labelled rows, so the
// numbers can never fall out of sync with the calculator further down the
// page (Section 10 of the brief: "table must use actual approved values only").
function FeeTable() {
  return (
    <div className="overflow-hidden rounded-lg border border-rule">
      <table className="w-full text-sm">
        <caption className="sr-only">Durqo Success Fee by final sale price</caption>
        <thead>
          <tr className="bg-paper-sunk text-left text-xs uppercase tracking-wide text-ink-faint">
            <th scope="col" className="px-4 py-2.5 font-semibold">
              Final Sale Price
            </th>
            <th scope="col" className="px-4 py-2.5 font-semibold">
              Durqo Success Fee
            </th>
          </tr>
        </thead>
        <tbody className="mono">
          {SUCCESS_FEE_TIERS.map((tier) => (
            <tr key={tier.id} className="border-t border-rule">
              <td className="px-4 py-2.5 text-ink-soft">{tier.label}</td>
              <td className="px-4 py-2.5 text-ink">{fmtRate(tier.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SummaryCard({ eyebrow, children }: { eyebrow: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-rule bg-paper-raised p-5">
      <p className="mono text-xs font-semibold uppercase tracking-wide text-brand-strong">{eyebrow}</p>
      <p className="text-left text-sm leading-relaxed text-ink-soft">{children}</p>
    </div>
  );
}

// A small, unmissable status tag so a reader can't confuse a planned
// integration with something they can actually use today. Sep 6, 2026: the
// site owner explicitly required this distinction — see the "Planned
// payment system" block below.
function StatusBadge({ tone, children }: { tone: "live" | "planned"; children: React.ReactNode }) {
  return (
    <span
      className={`mono inline-flex items-center rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${
        tone === "live" ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-faint"
      }`}
    >
      {children}
    </span>
  );
}

// Worked example — the exact numbers below come straight out of
// computeSuccessFee(1000), never typed by hand, so they can't silently
// drift from the calculator the rest of the page (and eventually real
// payout math) shares.
function FeeExample() {
  const price = 1000;
  const breakdown = computeSuccessFee(price);
  const feeUSD = breakdown.feeCents / 100;
  const netUSD = breakdown.netCents / 100;
  const rows: [string, string][] = [
    ["Final Sale Price", fmtUSD(price)],
    ["Applicable Success Fee", fmtRate(breakdown.rate)],
    ["Durqo Seller Success Fee", fmtUSD(feeUSD)],
    ["Seller receives", fmtUSD(netUSD)],
    ["Durqo Buyer Commission", "$0"],
    ["Standard transaction cost", "Included"],
  ];
  return (
    <div className="rounded-lg border border-rule-strong bg-paper-sunk p-5">
      <p className="mb-3 text-sm font-semibold text-ink">Example: A business sells for {fmtUSD(price)}</p>
      <dl className="mono flex flex-col gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-left text-xs leading-relaxed text-ink-faint">
        The Buyer funds only the agreed {fmtUSD(price)} purchase price. The {fmtUSD(feeUSD)} Success Fee is deducted
        from the Seller&rsquo;s proceeds, not charged to the Buyer.
      </p>
    </div>
  );
}

// Steps match the real flow: Stripe Checkout pays straight into Durqo's own
// balance (no third-party escrow, no Stripe Connect), and seller payout is
// a manual admin step today. See src/lib/fees.ts for the fuller citation of
// where this was confirmed in the codebase and the project's own decision
// log.
const PAYMENT_FLOW = [
  "Buyer and Seller agree on the transaction through the Platform.",
  "Buyer pays the agreed purchase price securely through Durqo's payment provider, Stripe.",
  "Durqo holds the payment while the Buyer and Seller complete the transfer in a shared Transfer Room, described below.",
  "Once the Buyer approves the transfer, Durqo's Success Fee is deducted from the sale proceeds.",
  "The remaining balance is paid out to the Seller.",
];

// Sep 13, 2026: names the real Asset Transfer Room system (live for every
// payment channel — Stripe, SSLCommerz, Escrow.com — since Sep 12, 2026;
// see claude/asset-transfer-room-feasibility-addendum.md and
// claude/asset-transfer-post-purchase-redirect-and-payout-release-
// addendum.md) instead of the old one-line "until the Seller has
// transferred the agreed assets and the Buyer has confirmed receipt"
// placeholder, which described the outcome but not the actual mechanism
// buyers and sellers use, or what makes a sale final. Matches
// TransferRoomView.tsx's real buyer/seller actions.
const TRANSFER_ROOM_FLOW = [
  "Right after payment, the Buyer and Seller are both taken to a Transfer Room for that order (also listed under Asset Transfers in each dashboard).",
  "The Seller hands over each asset included in the sale, marking it submitted as they go.",
  "The Buyer reviews and marks each asset as received during an inspection window, then approves the transfer once everything matches what was agreed.",
  "Approving the transfer completes the sale and makes the Seller's payout eligible. If the Buyer reports an issue instead, Durqo reviews it before anything further happens with the funds.",
];

// Sep 10, 2026: Escrow.com (src/lib/escrow.ts) went live as a third
// checkout option alongside Stripe and SSLCommerz (see BuyNowButton.tsx,
// "Buy Now — Escrow.com"). Escrow.com is a genuine, independent, licensed
// third-party escrow company — unlike Stripe/SSLCommerz, it actually holds
// the Buyer's funds itself pending release, which is why this is the only
// payment method on this page ever described using the word "escrow."
// Steps below match Escrow.com's own transaction lifecycle (create ->
// parties agree and fund -> item transferred -> inspection period ->
// release), simplified to what a Buyer/Seller actually experience.
const ESCROW_TRANSACTION_FLOW = [
  {
    title: "Buyer funds Escrow.com",
    body: "Buyer pays the full purchase price into a transaction held by Escrow.com, an independent, licensed escrow company.",
  },
  {
    title: "Assets transfer",
    body: "Once Escrow.com confirms receipt of funds, the Seller transfers the agreed assets to the Buyer.",
  },
  {
    title: "Buyer inspects",
    body: "Buyer has an inspection period to confirm the assets match what was agreed before accepting the transaction.",
  },
  {
    title: "Escrow.com releases funds",
    body: "Once the Buyer accepts (or the inspection period lapses without an objection), Escrow.com releases the proceeds to the Seller.",
  },
];

// Sep 11, 2026: replaces the old "planned direct Stripe/SSLCommerz fee
// payment" concept, which was never built. What actually shipped is a
// withdrawal system (supabase/migrations 028-033,
// src/app/dashboard/seller/earnings) where the Success Fee is deducted
// automatically from a Seller's own proceeds at payout time — the Seller
// never pays it separately through Stripe or SSLCommerz. See
// payment-history-withdrawals-receipts-addendum.md for the fuller build
// history behind every figure below.
const PAYOUT_METHODS_LIST = [
  "Bank Transfer, PayPal, or Wise: no additional cap beyond the Seller's available balance.",
  "bKash, Rocket, or Nagad: each independently limited to ৳50,000 per day and ৳300,000 per month, converted at that day's market USD/BDT rate (Google's rate, minus a small margin). A payout larger than a method's limit is paid out in the largest amount that fits today, with the remainder available for a later request.",
];

// Sep 11, 2026: replaces the old "planned Bangladeshi rails" section
// (Buyer-side only, written entirely in the future tense). SSLCommerz has
// been a live Buyer payment option since Sep 9, 2026, and the withdrawal
// system above has supported bKash/Rocket/Nagad Seller payouts since
// Sep 10, 2026 — both are described here as what they actually are today.
const BD_PAYMENT_SUMMARY = [
  {
    title: "Bangladeshi Buyers",
    body: "Can fund a purchase in Bangladeshi Taka through SSLCommerz, using bKash, Rocket, Nagad, or a Bangladeshi bank account. The BDT amount and exchange rate are shown before you confirm.",
  },
  {
    title: "Bangladeshi Sellers",
    body: "Can request their sale proceeds be paid out via bKash, Rocket, or Nagad (subject to the daily/monthly limits above), in addition to Bank Transfer, PayPal, or Wise.",
  },
];

function StepFlow({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((step, i) => (
        <li key={step.title} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              {i + 1}
            </span>
            {i < steps.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-rule-strong lg:block" />}
          </div>
          <p className="text-left text-sm font-semibold text-ink">{step.title}</p>
          <p className="text-left text-xs leading-relaxed text-ink-soft">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

export default function TermsPage() {
  return (
    <main>
      <section className="border-b border-rule bg-paper-sunk py-16 sm:py-24">
        <Container>
          <div className="grid gap-10 md:grid-cols-2 md:items-start">
            <div>
              <p className="eyebrow mb-3">Legal</p>
              <h1 className="mb-4 text-4xl">Terms and Conditions</h1>
              <p className="max-w-[52ch] text-left text-ink-soft">
                These Terms and Conditions (&ldquo;Terms&rdquo;) govern your access to and use of Durqo&rsquo;s
                website, marketplace, and related services (together, the &ldquo;Platform&rdquo;). Please read
                them carefully before you create an account, list a business, or make a purchase.
              </p>
            </div>
            <div className="rounded-xl border border-rule-strong bg-paper-raised p-8">
              <p className="mono mb-2 text-xs text-ink-faint">EFFECTIVE {EFFECTIVE_DATE.toUpperCase()}</p>
              <h3 className="mb-1 text-2xl">Questions about these Terms?</h3>
              <p className="mb-4 text-left text-ink-soft">
                Contact us if you need help locating or understanding information about the Platform.
              </p>
              <a href="mailto:support@durqo.com" className="inline-block text-sm font-semibold text-brand-hover">
                support@durqo.com
              </a>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
            <TermsToc items={SECTIONS.map((s) => ({ id: s.id, num: s.num, title: s.title }))} />

            <div className="flex max-w-[760px] flex-col gap-10">
              <Section id="acceptance" num="01" title="Acceptance of These Terms">
                <p>
                  Welcome to Durqo. By creating an account, browsing listings, submitting a listing for sale, or
                  otherwise accessing or using our website, marketplace, and services, you agree to be bound by
                  these Terms and by our{" "}
                  <a href="/privacy" className="font-semibold text-brand-hover">
                    Privacy Policy
                  </a>
                  , which is incorporated into these Terms by reference. If you do not agree to these Terms in
                  full, you must not access or use the Platform.
                </p>
                <p>
                  You may use the Platform on behalf of a company or other legal entity, in which case you
                  represent that you have the authority to bind that entity to these Terms, and &ldquo;you&rdquo;
                  refers to both you individually and that entity.
                </p>
              </Section>

              <Section id="definitions" num="02" title="Definitions">
                <List
                  items={[
                    <>
                      <strong className="text-ink">Platform:</strong> the Durqo website, marketplace, and any
                      associated apps, APIs, or services operated by Durqo.
                    </>,
                    <>
                      <strong className="text-ink">Listing:</strong> a business, website, or digital asset
                      offered for sale by a Seller on the Platform.
                    </>,
                    <>
                      <strong className="text-ink">Seller:</strong> a user who creates a Listing to sell a
                      business, website, or digital asset.
                    </>,
                    <>
                      <strong className="text-ink">Buyer:</strong> a user who browses, inquires about, or
                      purchases a Listing.
                    </>,
                    <>
                      <strong className="text-ink">Offer:</strong> a price below the asking price that a Buyer
                    proposes through Make an Offer, or a price a Seller and Buyer agreed and set in a private
                    Close a Deal link.
                  </>,
                  <>
                    <strong className="text-ink">Deal Room:</strong> the private space on the Platform where a Buyer
                    and Seller share documents and questions about an accepted Offer.
                  </>,
                  <>
                    <strong className="text-ink">Business Passport:</strong> the public page for each Listing that
                    shows what Durqo checked about the business, how and when, built from Durqo&rsquo;s own records.
                  </>,
                  <>
                    <strong className="text-ink">Success Fee:</strong> the commission Durqo charges a Seller
                      when a Listing successfully sells, calculated as a percentage of the final sale price set
                      out in Section 6. Buyers are never charged a Durqo commission.
                    </>,
                  ]}
                />
              </Section>

              <Section id="eligibility" num="03" title="Eligibility & Account Registration">
                <List
                  items={[
                    "You must be at least 18 years old to register an account or use the Platform.",
                    "You must provide accurate, current, and complete information when registering an account, and keep that information up to date.",
                    "You are responsible for maintaining the confidentiality of your account credentials and for all activity that occurs under your account.",
                    "We reserve the right to refuse registration, or to suspend or terminate any account, that we reasonably believe violates these Terms.",
                  ]}
                />
              </Section>

              <Section id="buying-selling" num="04" title="The Buying and Selling Process">
                <p>
                  Durqo provides a marketplace that connects Sellers of online businesses, websites, and digital
                  assets with prospective Buyers. Durqo is not a party to the underlying sale; the agreement to
                  buy or sell a business is between the Buyer and the Seller. Durqo facilitates discovery,
                  listing review, communication, and payment through the Platform.
                </p>
                <SubHeading>4.1 Sellers</SubHeading>
                <List
                  items={[
                    "Sellers must provide accurate, complete, and non-misleading details about the business being listed, including financial data, website traffic, and revenue.",
                    "Listings must not contain false, exaggerated, or misleading claims, and any supporting screenshots or documents submitted for review must genuinely belong to the listed business.",
                    "Once a sale is agreed and payment has been made through Durqo's payment provider, the Buyer and Seller are taken to a shared Transfer Room, where the Seller must transfer all assets, accounts, and access included in the sale.",
                    "A Success Fee is charged only when a sale is completed; there is no charge simply for creating or maintaining a listing.",
                  ]}
                />
                <SubHeading>4.2 Buyers</SubHeading>
                <List
                  items={[
                    "Buyers are responsible for conducting their own due diligence on a business before committing to purchase it, including independently verifying any figures or claims that matter to their decision.",
                    "Payments must be made only through the payment methods approved on the Platform, never by paying a Seller directly outside the Platform.",
                    "Once the Seller has submitted the agreed assets in the Transfer Room, the Buyer should review and mark each item as received within a reasonable inspection window, then approve the transfer to release payment to the Seller, or report an issue instead if something doesn't match what was agreed (see Section 6).",
                    "Buyers acknowledge that acquiring an online business carries inherent risk, and that Durqo does not guarantee the future performance of any business purchased through the Platform.",
                  ]}
                />
                            <SubHeading>4.3 Buying at the asking price</SubHeading>
              <List
                items={[
                  "A Buyer may buy a Listing at its asking price in US Dollars through Stripe or Escrow.com, or in Bangladeshi Taka through SSLCommerz (for Buyers in Bangladesh). No identity verification, confidentiality terms or purchase agreement is needed for this, unless Durqo's risk review asks for verification on a specific order.",
                  "After payment, the handover happens in the Transfer Room described in Section 6.",
                ]}
              />
              <SubHeading>4.4 Offers</SubHeading>
              <List
                items={[
                  "A Buyer may propose a lower price with Make an Offer (at least $10). The Seller may accept, make a counter-offer or decline, and the Buyer may counter or withdraw. Each offer or counter-offer stays open for 72 hours.",
                  "Before an offer can be accepted or paid, both the Buyer and the Seller must have a verified identity (government ID reviewed by Durqo), because the confidentiality terms and the purchase agreement are signed in their legal names.",
                  "After an offer is accepted, the Buyer has 7 days to pay the agreed price, only after both sides have signed the purchase agreement (4.6). Offers are paid through Stripe or Escrow.com (US Dollars), or SSLCommerz (Bangladeshi Taka). The Success Fee is calculated on the agreed price.",
                  "An open or accepted offer closes automatically if the Listing is taken down or sold.",
                ]}
              />
              <SubHeading>4.5 Close a Deal (private deals)</SubHeading>
              <List
                items={[
                  "A Seller who has agreed a price with a Buyer they found themselves may create a private Close a Deal link for a live Listing. The link is valid for 14 days and may be cancelled by the Seller at any time.",
                  "The Buyer must have a verified identity to accept the link. The deal then follows the same path as an accepted offer: the Deal Room and confidentiality terms, the signed purchase agreement, payment held through Durqo, the Transfer Room and payout. The Success Fee is the same as for any sale on Durqo, and the Buyer pays no Durqo fee.",
                ]}
              />
              <SubHeading>4.6 The Deal Room, confidentiality terms and purchase agreement</SubHeading>
              <List
                items={[
                  "For an accepted offer or a Close a Deal sale, both sides accept Durqo's mutual confidentiality terms (the NDA shown in the Deal Room) under their legal names before the Deal Room opens. Information shared there may be used only to evaluate and complete the deal and must not be disclosed to anyone else.",
                  "Files in the Deal Room are stored privately and open only through Durqo. Every opening, upload and question is recorded and shown to both sides.",
                  "Durqo prepares a purchase agreement from the deal itself: both sides' verified legal names, the business and the assets included, the agreed price, Durqo's fee and the handover through the Transfer Room. Both sides sign electronically by typing their legal name; Durqo records the time, IP address and a digital fingerprint (SHA-256) of the agreement. Anyone can check an agreement at durqo.com/verify with its code.",
                  "The confidentiality terms and the purchase agreement are between the Buyer and the Seller. Durqo runs the Deal Room and keeps the records, but is not a party to the sale.",
                ]}
              />
              <SubHeading>4.7 Completing a sale</SubHeading>
              <List
                items={[
                  "When the Buyer approves the transfer, ownership passes to the Buyer and Durqo issues a Certificate of Transfer. It names the business, both sides and the date, but not the price, and can be checked at durqo.com/verify with its code. The sale is recorded in the Business Passport.",
                  "Both sides receive an after-sale checklist (passwords, accounts, backups and removing old access). The Seller helps with the Buyer's handover questions for 14 days, in addition to any post-sale support stated in the Listing.",
                  "After a sale, the Buyer and Seller may each leave a review of the other.",
                ]}
              />
            </Section>

            <Section id="verification" num="05" title="Verification, Connected Accounts & Business Passport">
              <List
                items={[
                  "Every Listing is reviewed by Durqo before it is published. Verification is not mandatory to publish; Buyers see what has and has not been verified, check by check: business ownership, revenue when the business earns income, and traffic when it has traffic.",
                  "A Listing shows the Verified listing badge only when every check that applies to it has passed. Badges and verification can never be bought, including through any membership or paid placement.",
                  "A check is done either from an account the Seller connected (read-only, such as Google Analytics, Google Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce) or by Durqo's own review of access given to support@durqo.com, documents, a screen recording or a live video call. Each check shows its method, the date and the period its numbers cover.",
                  "By connecting an account, a Seller authorises Durqo to read the data needed for the Listing (for example visitors, search clicks, channel views or monthly income), show those numbers on the Listing and the Business Passport, and use them to verify the Listing. Durqo never changes anything in a connected account. While an account is connected, the numbers read from it are updated daily and cannot be edited by hand. A Seller may disconnect at any time; connections end when the business is sold.",
                  "Verification confirms the evidence seen at the dates shown. It is not a guarantee of future income, traffic or performance, and it does not replace the Buyer's own due diligence. Durqo may ask for stronger proof, record a new check, or end a check if the evidence changes or turns out to be misleading.",
                  "Every Listing has a public Business Passport built only from Durqo's records: the checks, connected accounts, owners shown by number only, and sales completed on Durqo. Sellers cannot hide it; only Durqo can. After a sale on Durqo, the Passport passes to the new owner.",
                ]}
              />
            </Section>

              <Section id="payment-fees" num="06" title="Payment & Success Fee">
                <p className="text-left font-medium text-ink">
                  List for free. Pay a {SUCCESS_FEE_RANGE_LABEL} Success Fee only when your business sells.
                  Standard transaction costs included. Buyers pay no Durqo marketplace commission.
                </p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <SummaryCard eyebrow="Success Fee">{SUCCESS_FEE_RANGE_LABEL}, based on the Final Sale Price.</SummaryCard>
                  <SummaryCard eyebrow="Standard costs included">
                    Standard transaction costs are covered within the applicable Success Fee.
                  </SummaryCard>
                  <SummaryCard eyebrow="No buyer commission">Buyers pay no Durqo marketplace commission.</SummaryCard>
                </div>

                <p>
                  There are no listing fees for Sellers: creating and publishing a Listing is always free. Durqo
                  earns its Success Fee only when a Listing actually sells, calculated as a flat percentage of
                  the full final sale price (not a marginal or progressive calculation):
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-faint">
                      Success Fee Tiers
                    </p>
                    <FeeTable />
                  </div>
                  <div>
                    <p className="mb-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-faint">
                      Fee Calculation Example
                    </p>
                    <FeeExample />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <SubHeading>How payment works today: Stripe &amp; SSLCommerz</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <p>
                  For Stripe (card) and SSLCommerz (Bangladeshi Taka, via bKash, Rocket, Nagad, or bank) payments,
                  Durqo does not use a third-party escrow provider. Payments are processed directly through
                  Durqo&rsquo;s own payment provider:
                </p>
                <ol className="list-decimal space-y-2 pl-5 marker:text-rule-strong">
                  {PAYMENT_FLOW.map((step, i) => (
                    <li key={i} className="text-left">
                      {step}
                    </li>
                  ))}
                </ol>
                <p className="text-left text-xs leading-relaxed text-ink-faint">
                  Stripe (card) charges the Buyer&rsquo;s full purchase price in one payment, however large. For a
                  Bangladeshi Buyer paying in Bangladeshi Taka through SSLCommerz on a Listing priced above
                  $2,000, Durqo instead collects only the BDT equivalent of the first $2,000 through SSLCommerz at
                  checkout; Durqo then emails the Buyer payment instructions for the remaining balance, and the
                  sale isn&rsquo;t treated as complete until that remainder has been received and verified. Stripe
                  and SSLCommerz are independent payment processors, not escrow providers, and neither holds funds
                  on Durqo&rsquo;s behalf pending a separate release condition; this section will be updated
                  if that changes.
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <SubHeading>The Transfer Room</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <p>
                  Regardless of which payment method the Buyer chooses, once payment is made the Buyer and Seller
                  complete the handover of the business in a shared Transfer Room:
                </p>
                <ol className="list-decimal space-y-2 pl-5 marker:text-rule-strong">
                  {TRANSFER_ROOM_FLOW.map((step, i) => (
                    <li key={i} className="text-left">
                      {step}
                    </li>
                  ))}
                </ol>
                <p className="text-left text-xs leading-relaxed text-ink-faint">
                  This Transfer Room process is what Section 7 refers to when it describes a sale as
                  &ldquo;final&rdquo; and how a dispute raised during the inspection window is handled.
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <SubHeading>Escrow.com: independent third-party escrow</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <p>
                  As an alternative to paying through Durqo directly, a Buyer and Seller may instead choose to
                  complete a transaction through Escrow.com, a genuine, independent, licensed escrow company that
                  is not part of Durqo:
                </p>
                <StepFlow steps={ESCROW_TRANSACTION_FLOW} />
                <p className="text-left text-xs leading-relaxed text-ink-faint">
                  Durqo is not a party to funds held by Escrow.com, does not control their release, and does not
                  itself act as an escrow provider, bank, trustee, custodian, or guarantor for these transactions.
                  Escrow.com&rsquo;s own terms and dispute process, not these Terms, govern the handling and
                  release of funds it holds. Nothing in these Terms limits any right or remedy that cannot
                  lawfully be limited or excluded under applicable law.
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <SubHeading>How Durqo&rsquo;s Success Fee is collected</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <p>
                  The Success Fee is owed on every completed sale regardless of which payment method the Buyer
                  and Seller use, including sales completed through Escrow.com. Rather than being paid separately
                  through Stripe or SSLCommerz, it is deducted automatically from the Seller&rsquo;s own proceeds
                  when the Seller requests a payout of those proceeds through the Platform. Durqo reviews and
                  approves every payout request manually before funds are released. A Seller can request payout
                  through:
                </p>
                <List items={PAYOUT_METHODS_LIST} />
                <p className="text-left text-sm text-ink-soft">
                  Durqo normally aims to review and process eligible seller payout requests within 3–5 business
                  days. This is an estimated processing timeframe, not a guaranteed deposit date. Additional time may
                  be required for identity verification, compliance review, high-value transactions, incorrect
                  payout details, disputes, banking delays, provider delays or circumstances outside Durqo&rsquo;s
                  reasonable control.
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <SubHeading>Identity Verification (KYC)</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <List
                  items={[
                    "Identity Verification (KYC) is required before a Seller's first withdrawal, in addition to the optional public Verified badge shown on listings.",
                    "Buyers may be asked to complete identity or funds verification when required by the selected payment provider, transaction value, or Durqo's risk review; a flagged order's payout is held until this is resolved.",
                    "A Seller's verified name must match their payout account holder name; Durqo reviews this manually as part of every payout approval.",
                  ]}
                />

                <div className="mt-2 flex items-center gap-2">
                  <SubHeading>Bangladeshi Buyers and Sellers</SubHeading>
                  <StatusBadge tone="live">Currently operational</StatusBadge>
                </div>
                <p>Durqo supports local Bangladeshi payment rails on both sides of a transaction:</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {BD_PAYMENT_SUMMARY.map((row) => (
                    <div key={row.title} className="rounded-lg border border-rule bg-paper-raised p-5">
                      <p className="text-left text-sm font-semibold text-ink">{row.title}</p>
                      <p className="mt-1 text-left text-sm leading-relaxed text-ink-soft">{row.body}</p>
                    </div>
                  ))}
                </div>
                            <SubHeading>Optional services for Sellers</SubHeading>
              <List
                items={[
                  "Featured placement: a Seller may pay to show a live Listing in the homepage's Featured listings section for 7 days. It is a promotion only and has no effect on review, verification or badges.",
                  <>
                    Refer &amp; Earn: every account can share a referral link. Its rules, including how commissions are earned and
                    withdrawn, are on the{" "}
                    <a href="/earn" className="font-semibold text-brand-hover">
                      Refer &amp; Earn page
                    </a>
                    .
                  </>,
                ]}
              />
            </Section>

              <Section id="disputes" num="07" title="Cancellations, Refunds & Disputes">
                <List
                  items={[
                    "An order that has not been paid is not a sale. If payment is not received within 3 days of the order being placed (10 days for an Escrow.com purchase), the order is cancelled automatically, no money changes hands, and the listing stays available. The Seller is shown an order only once the Buyer's payment has been received.",
                    "Once the Buyer has marked the Seller's assets received in the Transfer Room and approved the transfer, the sale is final.",
                    "During the Transfer Room's inspection window, a Buyer who finds a problem with what was actually transferred should report an issue in the Transfer Room instead of approving it; Durqo reviews reported issues before the sale is treated as final.",
                    "When a Buyer reports an issue in the Transfer Room, the Seller is asked to respond within 72 hours, and the payout stays on hold while Durqo reviews it. Every report, answer, decision and hold is recorded with its date.",
                  "Durqo runs an automatic risk check on every paid order and may hold a Seller's payout when the risk is high or the payment is flagged, until a person at Durqo reviews it and releases the hold with a written note.",
                  "Refunds are granted only in cases of confirmed fraud, material misrepresentation, or a Seller's breach of the agreed transfer terms.",
                    "Any dispute relating to a transaction must be reported to Durqo within 7 days of the transaction's completion; disputes reported after this window may not be eligible for resolution through the Platform.",
                    "Where a dispute cannot be resolved directly between the Buyer and Seller, Durqo may, at its discretion and without obligation to do so, review the available evidence and help mediate a resolution, including through Stripe's own payment-dispute process where applicable.",
                  ]}
                />
                <p className="text-left text-sm text-ink-soft">
                  Nothing in these Terms limits any right or remedy that cannot lawfully be limited or excluded
                  under applicable law, including any non-waivable consumer-protection or payment-network
                  chargeback rights you may have.
                </p>
                <SubHeading>Transactions completed through Escrow.com</SubHeading>
                <p className="text-left text-sm text-ink-soft">
                  Section 6 describes Escrow.com, an independent third-party escrow option. Before Escrow.com
                  releases funds, a Buyer with concerns about the assets should raise them during Escrow.com&rsquo;s
                  own inspection period, since it is Escrow.com, not Durqo, that controls release of the funds it holds
                  during that window. Once Escrow.com has released funds to the Seller, the sale is final in the
                  same way as any other completed sale on the Platform, and the general reporting-window and
                  mediation process above applies. Durqo does not control funds held by Escrow.com and cannot
                  itself order or guarantee a refund of them; a refund or non-release decision made before
                  release is governed by Escrow.com&rsquo;s own terms and dispute process, not by Durqo.
                </p>
              </Section>

              <Section id="conduct" num="08" title="Prohibited Conduct">
                <p>When using the Platform, you must not:</p>
                <List
                  items={[
                    "Use the Platform for any illegal, fraudulent, or deceptive purpose.",
                    "Submit a Listing that misrepresents ownership, financials, traffic, or any other material fact about the business being sold.",
                    "Attempt to circumvent the Platform to complete a transaction directly with another user in order to avoid Durqo's Success Fee.",
                    "Engage in unauthorized reselling, spamming, scraping, or hacking of the Platform or another user's account.",
                    "Post content that is offensive, misleading, defamatory, or that infringes another party's rights.",
                    "Interfere with the normal operation of the Platform, including through malware, denial-of-service attempts, or automated bulk access.",
                  ]}
                />
              </Section>

              <Section id="ip" num="09" title="Intellectual Property">
                <p>
                  All content on the Platform, including the Durqo name, logo, trademarks, design, text, and
                  underlying software, is the property of Durqo or its licensors, and is protected by
                  applicable intellectual property laws. Nothing in these Terms grants you any right to use
                  Durqo&rsquo;s branding or content beyond what is necessary to use the Platform as intended, and
                  none of it may be copied, reproduced, or distributed without our prior written permission.
                </p>
                <p>
                  You retain ownership of any content you submit to the Platform (such as a Listing description
                  or verification documents), but you grant Durqo a limited, non-exclusive license to host,
                  display, and process that content for the purpose of operating the marketplace.
                </p>
              </Section>

              <Section id="liability" num="10" title="Disclaimers & Limitation of Liability">
                <p>
                  The Platform is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. To the
                  fullest extent permitted by law:
                </p>
                <List
                  items={[
                    "Durqo is not responsible for any losses resulting from a business transaction conducted through the Platform, including losses arising from a Seller's or Buyer's own misrepresentation, negligence, or breach of agreement.",
                    "Durqo does not guarantee the profits, growth, or future performance of any business listed or sold on the Platform.",
                    "Users assume full responsibility for their own transactions, including their own due diligence, and for complying with any laws applicable to their purchase or sale.",
                    "Durqo's total liability arising out of or relating to the Platform will not exceed the total Success Fees actually paid by you to Durqo in the twelve months preceding the claim.",
                  ]}
                />
                <p className="text-left text-sm text-ink-soft">
                  Nothing in these Terms limits any right or remedy that cannot lawfully be limited or excluded
                  under applicable law.
                </p>
              </Section>

              <Section id="indemnification" num="11" title="Indemnification">
                <p>
                  You agree to indemnify and hold Durqo, its officers, employees, and affiliates harmless from
                  any claim, loss, liability, or expense (including reasonable legal fees) arising out of your
                  use of the Platform, your breach of these Terms, or the accuracy of any information you submit
                  in connection with a Listing or a purchase.
                </p>
              </Section>

              <Section id="termination" num="12" title="Suspension & Termination">
                <p>
                  We reserve the right to suspend or terminate any account that violates these Terms, including
                  for fraudulent activity, repeated misrepresentation in a Listing, or abuse of other users or
                  the Platform. Where reasonably possible, we will provide notice and an opportunity to respond
                  before taking this step; in cases of suspected fraud or a risk to other users, we may act
                  immediately.
                </p>
                <p>You may close your own account at any time by contacting us, subject to any obligations from transactions already in progress.</p>
              </Section>

              <Section id="changes" num="13" title="Changes to These Terms">
                <p>
                  We may update these Terms from time to time to reflect changes to the Platform or applicable
                  law. When we make material changes, we will update the effective date at the top of this page.
                  Your continued use of the Platform after a change takes effect constitutes your acceptance of
                  the revised Terms.
                </p>
              </Section>

              <Section id="governing-law" num="14" title="Governing Law & Contact">
                <p>
                  These Terms are governed by the laws of Newfoundland and Labrador and the applicable federal
                  laws of Canada, without regard to conflict-of-law principles, except where mandatory local
                  consumer-protection law provides otherwise. If any provision of these Terms is found
                  unenforceable, the remaining provisions will continue in full force, and these Terms, together
                  with our Privacy Policy, constitute the entire agreement between you and Durqo regarding your
                  use of the Platform.
                </p>
                <p>If you have any questions about these Terms, please reach out.</p>
                <a href="mailto:support@durqo.com" className="inline-block w-fit font-semibold text-brand-hover">
                  support@durqo.com
                </a>
              </Section>
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
