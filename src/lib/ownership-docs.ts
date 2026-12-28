// 26 Dec 2026 (owner): ownership can be verified from the seller's documents
// when the name on them matches the seller's verified ID.

export type OwnershipDocType = "domain_registration" | "hosting_invoice" | "business_registration" | "platform_account" | "trademark" | "account_screenshot" | "other";

export const DOC_TYPE_LABEL: Record<OwnershipDocType, string> = {
  domain_registration: "Domain registration or registrar invoice",
  hosting_invoice: "Hosting or server invoice",
  business_registration: "Trade licence or company registration",
  platform_account: "App store / platform developer account",
  trademark: "Trademark or copyright registration",
  account_screenshot: "Screenshot of the account page showing you as owner or admin",
  other: "Other ownership document",
};

export const DOC_MAX_BYTES = 15 * 1024 * 1024;
const EXT = ["pdf", "png", "jpg", "jpeg", "webp"];

export function docFileError(name: string, size: number): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (!name.trim() || name.length > 200) return "Use a shorter file name.";
  if (!EXT.includes(ext)) return "Upload a PDF or an image (PNG, JPG, WEBP).";
  if (size <= 0) return "This file is empty.";
  if (size > DOC_MAX_BYTES) return "Files can be up to 15 MB.";
  return null;
}

export function docPath(listingId: string, docId: string, name: string): string {
  const ext = (name.toLowerCase().split(".").pop() ?? "pdf").replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
  return `${listingId}/${docId}.${ext}`;
}

export const isDocType = (t: string): t is OwnershipDocType => t in DOC_TYPE_LABEL;
