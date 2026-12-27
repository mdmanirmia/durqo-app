// Step 15 (26 Dec 2026): Durqo's digital purchase agreement. Filled from the
// accepted offer and both sides' verified legal names, signed electronically
// by both, with a signature certificate (document fingerprint, names, times).
// Owner decision 26 Dec 2026: written by Claude, no outside lawyer; the owner
// approves the wording.

export const AGREEMENT_VERSION = "v1-2026-12-26";
export const INSPECTION_DAYS = 7;
export const SUPPORT_DAYS = 14;
export const RESTRAINT_MONTHS = 12;

export type AgreementAsset = { name: string; buyerReceives: string | null; method: string | null };
export type AgreementInput = {
  reference: string;
  date: string; // YYYY-MM-DD
  sellerName: string;
  buyerName: string;
  businessTitle: string;
  businessUrl: string | null;
  category: string;
  priceUsd: number;
  feeRate: number;
  feeUsd: number;
  assets: AgreementAsset[];
};
export type AgreementSection = { title: string; points: string[] };

const usd = (n: number) => `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function buildAgreement(a: AgreementInput): { title: string; sections: AgreementSection[]; text: string } {
  const assetLines = a.assets.length
    ? a.assets.map((x, i) => `${i + 1}. ${x.name}${x.buyerReceives ? `: ${x.buyerReceives}` : ""}${x.method ? ` (handover: ${x.method})` : ""}`)
    : ["The business as described in the listing (no separate asset list was given)."];
  const sections: AgreementSection[] = [
    {
      title: "1. The parties",
      points: [
        `Seller: ${a.sellerName}. Buyer: ${a.buyerName}. Both names are the legal names on the ID each side verified with Durqo.`,
        "Durqo Marketplace Inc. (St. John's, Newfoundland and Labrador, Canada) runs the marketplace, holds the payment and keeps the record of this agreement. Durqo is not a party to the sale, and is not a broker or a law firm.",
      ],
    },
    {
      title: "2. What is being sold",
      points: [
        `The online business "${a.businessTitle}"${a.businessUrl ? ` (${a.businessUrl})` : ""}, category: ${a.category}.`,
        "It includes these assets, as listed by the seller:",
        ...assetLines,
        "Anything not listed above is not part of the sale, unless both sides agree in writing in the Durqo deal room.",
      ],
    },
    {
      title: "3. Price and payment",
      points: [
        `Price: ${usd(a.priceUsd)}, paid by the buyer through Durqo.`,
        "Durqo holds the payment until the handover is approved, as set out in section 5. The seller receives nothing before then.",
        `Durqo's success fee is ${Math.round(a.feeRate * 100)}% of the price (${usd(a.feeUsd)}), taken from the seller's proceeds. The buyer pays no Durqo fee. Payment-company charges and currency conversion follow Durqo's Terms of Service.`,
      ],
    },
    {
      title: "4. Handover",
      points: [
        "After payment, the seller hands over each listed asset in the Durqo Transfer Room, with the logins, files and access needed to run the business.",
        `The buyer then has ${INSPECTION_DAYS} days to check that everything matches the listing and this agreement, and either approves the handover or reports an issue in the Transfer Room.`,
      ],
    },
    {
      title: "5. When ownership passes",
      points: [
        "Ownership of the business and every listed asset, including the seller's rights in its content, code, designs and brand, passes to the buyer when the buyer approves the handover, or when the inspection window ends without an issue being reported.",
        "Durqo then releases the payment to the seller, less the fee, under Durqo's payout rules.",
      ],
    },
    {
      title: "6. The seller's promises",
      points: [
        "The seller owns the business and has the right to sell it, and nobody else has a claim on it.",
        "What the seller said in the listing and shared in the deal room (including income, traffic and expenses) is true and not misleading, to the best of the seller's knowledge.",
        "The seller has disclosed any debts, legal disputes, platform warnings, licences or third-party rules that affect the business.",
        "To the seller's knowledge, the business does not infringe anyone else's rights.",
      ],
    },
    {
      title: "7. The buyer's promises",
      points: [
        "The buyer is legally able to enter this agreement, and the money comes from lawful sources.",
        "The buyer has had the chance to check the business and ask questions, and accepts it as it is, apart from the seller's promises in section 6.",
      ],
    },
    {
      title: "8. After the sale",
      points: [
        `For ${SUPPORT_DAYS} days after ownership passes, the seller answers the buyer's reasonable questions and helps finish moving any access.`,
        `For ${RESTRAINT_MONTHS} months after ownership passes, the seller will not start or run a business that copies this one, use its name, or approach its customers, staff or suppliers to take them away.`,
        "The seller keeps the business's information private, stops using it, and deletes their copies once handed over, except records the law requires them to keep.",
      ],
    },
    {
      title: "9. If something goes wrong",
      points: [
        "An issue reported during the inspection window follows Durqo's dispute process: the seller has 72 hours to answer, then Durqo reviews both sides and decides whether the payment is released, partly refunded or refunded.",
        "If the seller's promises in section 6 turn out to be untrue, the buyer may claim back what they lost, up to the price paid. This limit does not apply to fraud.",
        "Before payment, either side may walk away. After payment, the deal can only be undone by agreement of both sides or through Durqo's dispute process.",
      ],
    },
    {
      title: "10. Taxes",
      points: ["Each side is responsible for its own taxes on this sale."],
    },
    {
      title: "11. General",
      points: [
        "This agreement, the deal room confidentiality terms and Durqo's Terms of Service are the whole agreement between the buyer and the seller about this sale. If they conflict, this agreement wins between the buyer and the seller; Durqo's Terms of Service govern Durqo's own role.",
        "Both sides agree to sign electronically. An electronic signature here counts the same as a handwritten one. Durqo keeps the signature certificate (names, times, IP addresses and the document fingerprint).",
        "This agreement is governed by the laws of Newfoundland and Labrador and the federal laws of Canada that apply there, and its courts decide any dispute that Durqo's dispute process does not settle.",
        "Each side may get its own legal or tax advice before signing.",
      ],
    },
  ];
  const title = "Purchase Agreement for an Online Business";
  const text = [
    `${title}`,
    `Version ${AGREEMENT_VERSION} · Reference ${a.reference} · Date ${a.date}`,
    ...sections.flatMap((s) => [s.title, ...s.points]),
  ].join("\n");
  return { title, sections, text };
}

/** Short code for the public verification page (no personal data in it). */
export function verifyCode(hashHex: string): string {
  return hashHex.slice(0, 12).toUpperCase();
}

/** "Md Rahim Uddin" -> "M. R. U." for the public verification page. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(" ");
}

/** The typed signature must match the verified legal name (case and spacing aside). */
export function signatureMatches(typed: string, legal: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return n(typed).length >= 2 && n(typed) === n(legal);
}
