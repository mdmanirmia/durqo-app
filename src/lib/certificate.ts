// Step 18 (26 Dec 2026): finishing a deal. Transfer certificate text,
// after-sale checklists and the seller's support window.

import { SUPPORT_DAYS } from "@/lib/agreement";

export const CERT_VERSION = "v1-2026-12-26";

export type CertificateInput = {
  reference: string;
  businessTitle: string;
  businessUrl: string | null;
  category: string;
  sellerName: string;
  buyerName: string;
  namesVerified: boolean;
  completedAt: string; // ISO
  items: string[];
  agreementCode: string | null;
};

const day = (iso: string) => new Date(iso).toISOString().slice(0, 10);

export function buildCertificate(c: CertificateInput): { title: string; lines: string[]; text: string } {
  const title = "Certificate of Transfer";
  const lines = [
    `This certifies that the online business "${c.businessTitle}"${c.businessUrl ? ` (${c.businessUrl})` : ""}, category ${c.category}, was sold through Durqo.`,
    `Seller: ${c.sellerName}. Buyer and new owner: ${c.buyerName}.${c.namesVerified ? " Both names were verified by Durqo from government ID." : " Names as shown on the Durqo accounts."}`,
    `Ownership passed to the buyer on ${day(c.completedAt)}, when the buyer approved the handover in the Durqo Transfer Room.`,
    c.items.length ? `Assets handed over and accepted by the buyer: ${c.items.join("; ")}.` : "Assets handed over and accepted by the buyer as listed in the Transfer Room.",
    c.agreementCode ? `Purchase agreement: ${c.agreementCode} (check at durqo.com/verify/${c.agreementCode}).` : "The sale followed Durqo's Terms of Service.",
    "Issued by Durqo Marketplace Inc., St. John's, Newfoundland and Labrador, Canada. Durqo held the payment until the handover was approved.",
  ];
  const text = [title, `Version ${CERT_VERSION} · Reference ${c.reference}`, ...lines].join("\n");
  return { title, lines, text };
}

export const CHECKLIST: Record<"buyer" | "seller", { id: string; text: string }[]> = {
  buyer: [
    { id: "passwords", text: "Change every password and turn on two-step login on the accounts you received" },
    { id: "domain_contact", text: "Put your own name and email on the domain, hosting and app-store accounts" },
    { id: "payments", text: "Move payment, payout and ad accounts (Stripe, PayPal, AdSense...) to your own" },
    { id: "backups", text: "Make your own backup of the website, code and content" },
    { id: "remove_seller", text: "Check the seller no longer has access anywhere" },
  ],
  seller: [
    { id: "remove_access", text: "Remove yourself from every account you handed over" },
    { id: "billing", text: "Move or cancel any bill for the business that is still in your name" },
    { id: "delete_copies", text: "Delete your copies of the business's files and customer data (agreement, section 8)" },
    { id: "support", text: `Answer the buyer's questions for ${SUPPORT_DAYS} days after the sale` },
  ],
};

export function supportEnds(completedAt: string): Date {
  return new Date(new Date(completedAt).getTime() + SUPPORT_DAYS * 86400000);
}
