// Step 14 (26 Dec 2026): private document room for an accepted offer.

export const NDA_VERSION = "draft-2026-12-26";
/** DRAFT: plain-language confidentiality terms, awaiting the owner's lawyer (Step 6). Not live until approved. */
export const NDA_IS_DRAFT = true;
export const NDA_TERMS: string[] = [
  "I will keep everything shared in this deal room private and use it only to decide on and complete this purchase.",
  "I will not copy, publish or pass it to anyone except my own advisers (lawyer, accountant, partner), who must keep it private too.",
  "I will not contact the business's customers, staff or suppliers without the other side's written OK.",
  "If the deal does not go ahead, I will delete what I downloaded from this room.",
  "Durqo records who opened which file and when.",
];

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
