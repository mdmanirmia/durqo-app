import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { CERT_VERSION, buildCertificate, type CertificateInput } from "@/lib/certificate";
import { sha256 } from "@/lib/agreement.server";
import { verifyCode } from "@/lib/agreement";
import { CATEGORY_MAP } from "@/lib/categories";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export type CertificateRecord = { verifyCode: string; textHash: string; issuedAt: string; input: CertificateInput; intact: boolean };

/** Issues the transfer certificate for a completed order (once). Returns null when the order isn't completed. */
export async function ensureCertificate(admin: AdminClient, orderId: string): Promise<CertificateRecord | null> {
  const existing = await loadCertificate(admin, orderId);
  if (existing) return existing;
  const { data: o } = await admin.from("orders").select("id, listing_id, buyer_id, seller_id, status, completed_at, offer_id").eq("id", orderId).maybeSingle();
  if (!o || o.status !== "completed" || o.buyer_id === o.seller_id) return null;
  const [{ data: listing }, { data: people }, { data: room }] = await Promise.all([
    admin.from("listings").select("title, business_url, category_id").eq("id", o.listing_id).maybeSingle(),
    admin.from("profiles").select("id, full_name, legal_name, is_verified").in("id", [o.buyer_id, o.seller_id]),
    admin.from("asset_transfer_rooms").select("id, payout_eligible_at").eq("order_id", o.id).maybeSingle(),
  ]);
  const { data: items } = room
    ? await admin.from("asset_transfer_items").select("name, status").eq("room_id", room.id).order("created_at", { ascending: true })
    : { data: [] };
  // Names: the ones both sides used for the confidentiality terms (offer deals), else the verified legal name.
  let sellerName: string | null = null;
  let buyerName: string | null = null;
  let agreementCode: string | null = null;
  if (o.offer_id) {
    const { data: dr } = await admin.from("deal_rooms").select("id").eq("offer_id", o.offer_id).maybeSingle();
    if (dr) {
      const [{ data: ndas }, { data: ag }] = await Promise.all([
        admin.from("deal_room_ndas").select("user_id, legal_name").eq("room_id", dr.id),
        admin.from("deal_agreements").select("verify_code").eq("room_id", dr.id).maybeSingle(),
      ]);
      sellerName = ((ndas ?? []).find((n) => n.user_id === o.seller_id)?.legal_name as string) ?? null;
      buyerName = ((ndas ?? []).find((n) => n.user_id === o.buyer_id)?.legal_name as string) ?? null;
      agreementCode = (ag?.verify_code as string) ?? null;
    }
  }
  const p = new Map((people ?? []).map((x) => [x.id as string, x]));
  const verifiedName = (id: string) => {
    const x = p.get(id);
    return x?.is_verified && x.legal_name ? (x.legal_name as string) : null;
  };
  sellerName = sellerName ?? verifiedName(o.seller_id as string);
  buyerName = buyerName ?? verifiedName(o.buyer_id as string);
  const namesVerified = !!sellerName && !!buyerName;
  const input: CertificateInput = {
    reference: (o.id as string).slice(0, 8).toUpperCase(),
    businessTitle: (listing?.title as string) ?? "Business",
    businessUrl: (listing?.business_url as string) ?? null,
    category: CATEGORY_MAP[(listing?.category_id as string) ?? ""]?.name ?? ((listing?.category_id as string) ?? ""),
    sellerName: sellerName ?? ((p.get(o.seller_id as string)?.full_name as string) || "Seller"),
    buyerName: buyerName ?? ((p.get(o.buyer_id as string)?.full_name as string) || "Buyer"),
    namesVerified,
    completedAt: ((o.completed_at as string) ?? (room?.payout_eligible_at as string) ?? new Date().toISOString()) as string,
    items: (items ?? []).filter((i) => i.status === "accepted" || i.status === "received").map((i) => i.name as string),
    agreementCode,
  };
  const { text } = buildCertificate(input);
  const hash = sha256(text);
  const { error } = await admin.from("transfer_certificates").insert({
    order_id: o.id,
    listing_id: o.listing_id,
    body: { ...input, version: CERT_VERSION },
    text,
    text_hash: hash,
    verify_code: verifyCode(hash),
  });
  if (error && error.code !== "23505") return null;
  if (error) return loadCertificate(admin, orderId); // issued at the same moment by another request
  // Built here rather than read back: Next.js reuses identical reads within one
  // request, so reading again would return the earlier empty result.
  return { verifyCode: verifyCode(hash), textHash: hash, issuedAt: new Date().toISOString(), input, intact: true };
}

export async function loadCertificate(admin: AdminClient, orderId: string): Promise<CertificateRecord | null> {
  const { data: c } = await admin.from("transfer_certificates").select("body, text, text_hash, verify_code, issued_at").eq("order_id", orderId).maybeSingle();
  if (!c) return null;
  const input = c.body as CertificateInput;
  return {
    verifyCode: c.verify_code as string,
    textHash: c.text_hash as string,
    issuedAt: c.issued_at as string,
    input,
    intact: sha256(c.text as string) === c.text_hash && buildCertificate(input).text === c.text,
  };
}
