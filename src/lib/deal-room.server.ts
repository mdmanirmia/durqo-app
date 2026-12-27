import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roomAccess, type RoomAccess } from "@/lib/deal-room";
import { loadAgreement } from "@/lib/agreement.server";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;
export type Side = "buyer" | "seller" | "admin";

export type RoomView = {
  id: string;
  offerId: string;
  listingTitle: string;
  listingSlug: string | null;
  amount: number;
  offerStatus: string;
  side: Side;
  me: string;
  access: RoomAccess;
  buyerIdVerified: boolean;
  sellerIdVerified: boolean;
  myLegalName: string | null;
  ndas: { side: "buyer" | "seller"; legalName: string; acceptedAt: string }[];
  files: { id: string; name: string; sizeBytes: number; note: string | null; createdAt: string; byMe: boolean; bySide: "buyer" | "seller" }[];
  questions: { id: string; question: string; answer: string | null; askedAt: string; answeredAt: string | null; byMe: boolean }[];
  log: { at: string; who: "buyer" | "seller" | "admin"; action: string; fileName: string | null }[];
  agreement: { verifyCode: string; createdAt: string; intact: boolean; signed: { role: "buyer" | "seller"; at: string }[]; buyerName: string; sellerName: string } | null;
};

/** The room for an accepted (or paid) offer, created the first time it is needed. */
export async function ensureRoom(admin: AdminClient, offerId: string): Promise<string | null> {
  const { data: existing } = await admin.from("deal_rooms").select("id").eq("offer_id", offerId).maybeSingle();
  if (existing) return existing.id as string;
  const { data: o } = await admin.from("listing_offers").select("id, listing_id, buyer_id, seller_id, status").eq("id", offerId).maybeSingle();
  if (!o || !["accepted", "purchased"].includes(o.status as string)) return null;
  const { data: created, error } = await admin
    .from("deal_rooms")
    .insert({ offer_id: o.id, listing_id: o.listing_id, buyer_id: o.buyer_id, seller_id: o.seller_id })
    .select("id")
    .single();
  if (error) {
    const { data: again } = await admin.from("deal_rooms").select("id").eq("offer_id", offerId).maybeSingle();
    return (again?.id as string) ?? null;
  }
  return created.id as string;
}

/** The signed-in user and their side in a room (buyer, seller, or Durqo admin), or null. */
export async function roomContext(roomId: string) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: room } = await admin.from("deal_rooms").select("id, offer_id, listing_id, buyer_id, seller_id").eq("id", roomId).maybeSingle();
  if (!room) return null;
  let side: Side | null = room.buyer_id === user.id ? "buyer" : room.seller_id === user.id ? "seller" : null;
  if (!side) {
    const { data: p } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (p?.role === "admin") side = "admin";
  }
  if (!side) return null;
  const [{ data: offer }, { data: people }, { data: ndas }] = await Promise.all([
    admin.from("listing_offers").select("amount, status").eq("id", room.offer_id).maybeSingle(),
    admin.from("profiles").select("id, is_verified, legal_name").in("id", [room.buyer_id, room.seller_id, user.id]),
    admin.from("deal_room_ndas").select("user_id, legal_name, accepted_at").eq("room_id", room.id),
  ]);
  const p = new Map((people ?? []).map((x) => [x.id as string, x]));
  const nda = new Map((ndas ?? []).map((n) => [n.user_id as string, n]));
  const access = roomAccess({
    offerStatus: (offer?.status as string) ?? "",
    buyerIdVerified: !!p.get(room.buyer_id as string)?.is_verified,
    sellerIdVerified: !!p.get(room.seller_id as string)?.is_verified,
    buyerNda: nda.has(room.buyer_id as string),
    sellerNda: nda.has(room.seller_id as string),
  });
  return { admin, user, room, side, offer, people: p, nda, access };
}

export async function loadRoomView(roomId: string): Promise<RoomView | null> {
  const ctx = await roomContext(roomId);
  if (!ctx) return null;
  const { admin, user, room, side, offer, people, nda, access } = ctx;
  const sideOf = (id: string | null): "buyer" | "seller" | "admin" => (id === room.buyer_id ? "buyer" : id === room.seller_id ? "seller" : "admin");
  const [{ data: listing }, { data: files }, { data: qs }, { data: log }] = await Promise.all([
    admin.from("listings").select("title, slug, status").eq("id", room.listing_id).maybeSingle(),
    access === "open" || side === "admin"
      ? admin.from("deal_room_files").select("id, name, size_bytes, note, created_at, uploaded_by").eq("room_id", room.id).is("removed_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    access === "open" || side === "admin"
      ? admin.from("deal_room_questions").select("id, question, answer, created_at, answered_at, asked_by").eq("room_id", room.id).order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    admin.from("deal_room_log").select("at, user_id, action, file_id, deal_room_files(name)").eq("room_id", room.id).order("at", { ascending: false }).limit(200),
  ]);
  const ag = access === "open" || side === "admin" ? await loadAgreement(admin, room.id as string) : null;
  return {
    agreement: ag
      ? {
          verifyCode: ag.verifyCode,
          createdAt: ag.createdAt,
          intact: ag.intact,
          signed: ag.signatures.map((x) => ({ role: x.role, at: x.signedAt })),
          buyerName: ag.input.buyerName,
          sellerName: ag.input.sellerName,
        }
      : null,
    id: room.id as string,
    offerId: room.offer_id as string,
    listingTitle: (listing?.title as string) ?? "Listing",
    listingSlug: listing?.status === "published" ? ((listing?.slug as string) ?? null) : null,
    amount: Number(offer?.amount ?? 0),
    offerStatus: (offer?.status as string) ?? "",
    side,
    me: user.id,
    access,
    buyerIdVerified: !!people.get(room.buyer_id as string)?.is_verified,
    sellerIdVerified: !!people.get(room.seller_id as string)?.is_verified,
    myLegalName: (people.get(user.id)?.legal_name as string) ?? null,
    ndas: (["buyer", "seller"] as const)
      .map((s) => {
        const n = nda.get((s === "buyer" ? room.buyer_id : room.seller_id) as string);
        return n ? { side: s, legalName: n.legal_name as string, acceptedAt: n.accepted_at as string } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x),
    files: (files ?? []).map((f) => ({
      id: f.id as string,
      name: f.name as string,
      sizeBytes: Number(f.size_bytes),
      note: (f.note as string) ?? null,
      createdAt: f.created_at as string,
      byMe: f.uploaded_by === user.id,
      bySide: (f.uploaded_by === room.buyer_id ? "buyer" : "seller") as "buyer" | "seller",
    })),
    questions: (qs ?? []).map((q) => ({
      id: q.id as string,
      question: q.question as string,
      answer: (q.answer as string) ?? null,
      askedAt: q.created_at as string,
      answeredAt: (q.answered_at as string) ?? null,
      byMe: q.asked_by === user.id,
    })),
    log: (log ?? []).map((l) => {
      const f = (Array.isArray(l.deal_room_files) ? l.deal_room_files[0] : l.deal_room_files) as { name?: string } | null;
      return { at: l.at as string, who: sideOf(l.user_id as string | null), action: l.action as string, fileName: f?.name ?? null };
    }),
  };
}
