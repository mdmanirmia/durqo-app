// Step 14 (26 Dec 2026): private document room for an accepted offer.

export const NDA_VERSION = "v1-2026-12-26";
/** Owner decision 26 Dec 2026: no outside lawyer; Claude writes the terms and the owner approves them. */
export const NDA_IS_DRAFT = false;

export type NdaSection = { title: string; points: string[] };

// Written 26 Dec 2026 (owner decision: no outside lawyer; the owner approves the wording). Based on how business
// sale NDAs usually work (mutual, deal-purpose only, return/delete, no
// contacting staff or customers) and on Canada's privacy law for business
// transactions (PIPEDA s. 7.2: personal information shared for a deal must be
// needed for it, used only for it, protected, and returned or destroyed if
// the deal does not go ahead). It follows who owns what when the business
// changes hands: before closing the buyer protects the seller's information;
// after closing the business information belongs to the buyer, and the
// seller must keep it private.
export const NDA_SECTIONS: NdaSection[] = [
  {
    title: "1. Who this is between",
    points: [
      "The buyer and the seller named below, for the business in this deal room only. Both of you accept these terms under your legal names, after Durqo checked your ID.",
      "Durqo Marketplace Inc. runs the deal room and keeps the record of this agreement. Durqo is not a party to the sale.",
    ],
  },
  {
    title: "2. What is confidential",
    points: [
      "Everything shared in this room or about this deal that is not already public: accounts, income and traffic data, logins, code, designs, supplier and customer details, staff details, plans, and your own notes or summaries made from them.",
      "The deal itself: that it is happening, the price and the terms.",
      "Not confidential: information that is already public (not through a breach of these terms), that you already had lawfully, that you got lawfully from someone else who was free to share it, or that you created yourself without using the shared information.",
    ],
  },
  {
    title: "3. How you may use it",
    points: [
      "Only to decide whether to buy or sell this business, and to complete the sale.",
      "Share it only with your own advisers (for example a lawyer, accountant or business partner) who need it for this deal and who keep it private on the same terms. You are responsible for them.",
      "Keep it safe: do not post it, forward it to others, or store it where others can see it.",
    ],
  },
  {
    title: "4. Customers' and staff's personal information",
    points: [
      "The seller shares personal information (for example customer lists or staff details) only when it is needed to decide on or complete the sale, and anonymised or summarised wherever that is enough.",
      "The buyer uses it only for this deal, protects it, and does not contact those people before the sale is complete.",
      "If the deal does not go ahead, the buyer deletes or returns it straight away.",
    ],
  },
  {
    title: "5. No contacting or poaching",
    points: [
      "Before the sale is complete, the buyer does not contact the business's customers, staff, contractors or suppliers about the business without the seller's written OK.",
      "If the deal does not go ahead, the buyer does not try to hire the business's staff or win its customers using what was shared here, for 12 months.",
    ],
  },
  {
    title: "6. If the sale is completed (ownership passes to the buyer)",
    points: [
      "From the moment ownership passes, the business's information belongs to the buyer. The buyer no longer owes the seller confidentiality about it.",
      "From then on the seller must keep the business's information private, must not use it, and must hand over and then delete their copies, except records the law requires them to keep.",
      "The price and terms of the deal stay confidential for both sides.",
      "Anything else about the sale, for example the seller not competing or helping after the sale, belongs in the purchase agreement, not here.",
    ],
  },
  {
    title: "7. If the sale is not completed",
    points: [
      "Either side may stop at any time. Sharing information does not oblige anyone to buy or sell.",
      "Within 14 days, delete or return everything you received about this deal, including copies and notes, except anything the law requires you to keep (which stays confidential).",
    ],
  },
  {
    title: "8. If the law requires disclosure",
    points: [
      "If a court, regulator or the law requires you to disclose something, you may disclose only what is required, and you tell the other side first if the law allows it.",
    ],
  },
  {
    title: "9. How long this lasts",
    points: [
      "These terms last for 2 years from today. Trade secrets and personal information stay protected for as long as they remain confidential.",
    ],
  },
  {
    title: "10. Records and breaches",
    points: [
      "Durqo records who accepted these terms, under which name, and when, and who opened which file in this room and when. Durqo may share this record with either side, or with a court, if there is a dispute.",
      "Either side may ask a court to stop a breach as well as claim for any loss. Durqo may suspend the account of anyone who breaks these terms.",
    ],
  },
  {
    title: "11. Law",
    points: [
      "These terms are governed by the laws of Newfoundland and Labrador and the federal laws of Canada that apply there.",
    ],
  },
];

/** The terms as one flat list (older code and the record of what was accepted). */
export const NDA_TERMS: string[] = NDA_SECTIONS.flatMap((s) => s.points);

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT = ["pdf", "png", "jpg", "jpeg", "webp", "csv", "xlsx", "xls", "docx", "doc", "txt", "zip"];

export type RoomAccess = "offer_not_active" | "needs_id" | "needs_nda" | "open";

/**
 * Who may use the room. The offer must be accepted (or already paid). Both
 * sides need a verified ID (owner: ID at deal start). Both accept the
 * confidentiality terms under their legal names before anything opens.
 */
export function roomAccess(input: { offerStatus: string; buyerIdVerified: boolean; sellerIdVerified: boolean; buyerNda: boolean; sellerNda: boolean }): RoomAccess {
  if (!["accepted", "purchased"].includes(input.offerStatus)) return "offer_not_active";
  if (!input.buyerIdVerified || !input.sellerIdVerified) return "needs_id";
  if (!input.buyerNda || !input.sellerNda) return "needs_nda";
  return "open";
}

/** Returns an error message, or null when the file is allowed. */
export function fileError(name: string, size: number): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (!name.trim() || name.length > 200) return "Use a shorter file name.";
  if (!ALLOWED_EXT.includes(ext)) return "Allowed files: PDF, images, spreadsheets, Word, text or ZIP.";
  if (size <= 0) return "This file is empty.";
  if (size > MAX_FILE_BYTES) return "Files can be up to 25 MB.";
  return null;
}

/** Storage path: one folder per room, random id, original extension only. */
export function filePath(roomId: string, fileId: string, name: string): string {
  const ext = (name.toLowerCase().split(".").pop() ?? "bin").replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  return `${roomId}/${fileId}.${ext}`;
}

export function cleanLegalName(s: string): string | null {
  const v = s.replace(/\s+/g, " ").trim();
  return v.length >= 2 && v.length <= 200 ? v : null;
}
