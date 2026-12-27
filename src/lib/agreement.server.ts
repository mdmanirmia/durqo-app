import "server-only";
import { createHash } from "node:crypto";
import type { createAdminClient } from "@/lib/supabase/admin";
import { AGREEMENT_VERSION, buildAgreement, verifyCode, type AgreementInput } from "@/lib/agreement";
import { computeSuccessFee, successFeeRate } from "@/lib/fees";
import { CATEGORY_MAP } from "@/lib/categories";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export type AgreementRecord = {
  id: string;
  version: string;
  verifyCode: string;
  textHash: string;
  createdAt: string;
  input: AgreementInput;
  intact: boolean;
  signatures: { role: "buyer" | "seller"; typedName: string; signedAt: string; ip: string | null; userAgent: string | null }[];
};

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Builds the agreement for an open deal room (both IDs verified, both confidentiality terms accepted). */
export async function createAgreement(admin: AdminClient, roomId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existing } = await admin.from("deal_agreements").select("id").eq("room_id", roomId).maybeSingle();
  if (existing) return { ok: true };
  const { data: room } = await admin.from("deal_rooms").select("id, offer_id, listing_id, buyer_id, seller_id").eq("id", roomId).maybeSingle();
  if (!room) return { ok: false, error: "Deal room not found." };
  const [{ data: offer }, { data: listing }, { data: ndas }, { data: assets }] = await Promise.all([
    admin.from("listing_offers").select("amount, status").eq("id", room.offer_id).maybeSingle(),
    admin.from("listings").select("title, business_url, category_id").eq("id", room.listing_id).maybeSingle(),
    admin.from("deal_room_ndas").select("user_id, legal_name").eq("room_id", room.id),
    admin.from("listing_assets").select("name, buyer_receives, transfer_method, position").eq("listing_id", room.listing_id).order("position", { ascending: true }),
  ]);
  if (!offer || !["accepted", "purchased"].includes(offer.status as string)) return { ok: false, error: "The offer is no longer active." };
  const nameOf = (id: string) => (ndas ?? []).find((n) => n.user_id === id)?.legal_name as string | undefined;
  const sellerName = nameOf(room.seller_id as string);
  const buyerName = nameOf(room.buyer_id as string);
  if (!sellerName || !buyerName) return { ok: false, error: "Both sides must accept the confidentiality terms first." };
  const price = Number(offer.amount);
  const input: AgreementInput = {
    reference: (room.id as string).slice(0, 8).toUpperCase(),
    date: new Date().toISOString().slice(0, 10),
    sellerName,
    buyerName,
    businessTitle: (listing?.title as string) ?? "Business",
    businessUrl: (listing?.business_url as string) ?? null,
    category: CATEGORY_MAP[(listing?.category_id as string) ?? ""]?.name ?? ((listing?.category_id as string) ?? ""),
    priceUsd: price,
    feeRate: successFeeRate(price),
    feeUsd: computeSuccessFee(price).feeCents / 100,
    assets: (assets ?? []).map((a) => ({ name: a.name as string, buyerReceives: (a.buyer_receives as string) ?? null, method: (a.transfer_method as string) ?? null })),
  };
  const { text } = buildAgreement(input);
  const hash = sha256(text);
  const { error } = await admin.from("deal_agreements").insert({
    room_id: room.id,
    version: AGREEMENT_VERSION,
    body: input,
    text,
    text_hash: hash,
    verify_code: verifyCode(hash),
  });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't prepare the agreement. Please try again." };
  return { ok: true };
}

export async function loadAgreement(admin: AdminClient, roomId: string): Promise<AgreementRecord | null> {
  const { data: a } = await admin.from("deal_agreements").select("id, version, body, text, text_hash, verify_code, created_at").eq("room_id", roomId).maybeSingle();
  if (!a) return null;
  const { data: sigs } = await admin.from("deal_agreement_signatures").select("role, typed_name, signed_at, ip, user_agent").eq("agreement_id", a.id).order("signed_at", { ascending: true });
  const input = a.body as AgreementInput;
  // Integrity: the stored text must still match its fingerprint and the deal data.
  const intact = sha256(a.text as string) === a.text_hash && buildAgreement(input).text === a.text;
  return {
    id: a.id as string,
    version: a.version as string,
    verifyCode: a.verify_code as string,
    textHash: a.text_hash as string,
    createdAt: a.created_at as string,
    input,
    intact,
    signatures: (sigs ?? []).map((s) => ({
      role: s.role as "buyer" | "seller",
      typedName: s.typed_name as string,
      signedAt: s.signed_at as string,
      ip: (s.ip as string) ?? null,
      userAgent: (s.user_agent as string) ?? null,
    })),
  };
}

/** True when both the buyer and the seller have signed the agreement for this offer. */
export async function offerAgreementSigned(admin: AdminClient, offerId: string): Promise<boolean> {
  const { data: room } = await admin.from("deal_rooms").select("id").eq("offer_id", offerId).maybeSingle();
  if (!room) return false;
  const { data: a } = await admin.from("deal_agreements").select("id").eq("room_id", room.id).maybeSingle();
  if (!a) return false;
  const { data: sigs } = await admin.from("deal_agreement_signatures").select("role").eq("agreement_id", a.id);
  const roles = new Set((sigs ?? []).map((s) => s.role));
  return roles.has("buyer") && roles.has("seller");
}
