"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { esc } from "@/lib/listing-action-email";
import { ensureRoom } from "@/lib/deal-room.server";
import { INVITE_DAYS, INVITE_PAY_DAYS, inviteAmountError, inviteStatus } from "@/lib/deal-invite";

// Step 16 (26 Dec 2026): Close a Deal. Server-only table; every action checks
// who is asking.

const SITE = "https://www.durqo.com";
type R<T = object> = ({ ok: true } & T) | { ok: false; error: string; needsId?: boolean; needsLogin?: boolean };
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

async function me() {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { admin, user } : null;
}

export async function createDealInvite(listingId: string, amountRaw: number, buyerEmailRaw: string, noteRaw: string): Promise<R<{ token: string }>> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const { data: l } = await c.admin.from("listings").select("id, title, seller_id, status").eq("id", listingId).maybeSingle();
  if (!l || l.seller_id !== c.user.id) return { ok: false, error: "Choose one of your own listings." };
  if (l.status !== "published") return { ok: false, error: "The listing must be live (reviewed by Durqo) first." };
  const amount = Number(amountRaw);
  const err = inviteAmountError(amount);
  if (err) return { ok: false, error: err };
  const buyerEmail = buyerEmailRaw.trim().toLowerCase().slice(0, 200);
  if (buyerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) return { ok: false, error: "That email address doesn't look right." };
  const { count } = await c.admin.from("deal_invites").select("id", { count: "exact", head: true }).eq("seller_id", c.user.id).eq("status", "open");
  if ((count ?? 0) >= 20) return { ok: false, error: "You have 20 open invites. Cancel some first." };
  const token = randomBytes(24).toString("base64url");
  const note = noteRaw.trim().slice(0, 500) || null;
  const { error } = await c.admin.from("deal_invites").insert({
    token,
    listing_id: l.id,
    seller_id: c.user.id,
    amount,
    buyer_email: buyerEmail || null,
    note,
    expires_at: new Date(Date.now() + INVITE_DAYS * 86400000).toISOString(),
  });
  if (error) return { ok: false, error: "Couldn't create the invite. Please try again." };
  if (buyerEmail) {
    await sendEmail(
      buyerEmail,
      `Private invite: buy ${l.title} through Durqo`,
      `<p>You've been invited to buy <b>${esc(String(l.title))}</b> for <b>${usd(amount)}</b> through Durqo.</p>
       ${note ? `<p><i>${esc(note)}</i></p>` : ""}
       <p>Durqo checks both sides' ID, prepares a signed agreement, and holds your payment until the seller has handed everything over and you approve it.</p>
       <p><a href="${SITE}/deal/${token}">Open the private invite</a> (valid for ${INVITE_DAYS} days).</p>`
    );
  }
  revalidatePath("/dashboard/seller/close-deal");
  return { ok: true, token };
}

export async function cancelDealInvite(inviteId: string): Promise<R> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const { error } = await c.admin.from("deal_invites").update({ status: "cancelled" }).eq("id", inviteId).eq("seller_id", c.user.id).eq("status", "open");
  if (error) return { ok: false, error: "Couldn't cancel it." };
  revalidatePath("/dashboard/seller/close-deal");
  return { ok: true };
}

export async function acceptDealInvite(token: string): Promise<R<{ roomId: string }>> {
  const c = await me();
  if (!c) return { ok: false, needsLogin: true, error: "Log in or create a free account to accept." };
  const { data: inv } = await c.admin.from("deal_invites").select("*").eq("token", token).maybeSingle();
  if (!inv) return { ok: false, error: "This invite doesn't exist." };
  if (inviteStatus(inv, Date.now()) !== "open") return { ok: false, error: "This invite is no longer open. Ask the seller for a new link." };
  if (inv.seller_id === c.user.id) return { ok: false, error: "This is your own invite. Send the link to the buyer." };
  const { data: l } = await c.admin.from("listings").select("id, title, status, price, discounted_price").eq("id", inv.listing_id).maybeSingle();
  if (!l || l.status !== "published") return { ok: false, error: "This business is no longer available." };
  const { data: p } = await c.admin.from("profiles").select("is_verified").eq("id", c.user.id).maybeSingle();
  if (!p?.is_verified) return { ok: false, needsId: true, error: "Verify your ID first. Durqo checks both sides before a deal starts. Then come back to this link." };

  const at = new Date().toISOString();
  const amount = Number(inv.amount);
  const { data: offer, error } = await c.admin
    .from("listing_offers")
    .insert({
      listing_id: l.id,
      buyer_id: c.user.id,
      seller_id: inv.seller_id,
      amount,
      asking_price: Number(l.discounted_price ?? l.price),
      proposed_by: "seller",
      status: "accepted",
      message: inv.note,
      expires_at: at,
      accepted_at: at,
      pay_by: new Date(Date.now() + INVITE_PAY_DAYS * 86400000).toISOString(),
      history: [
        { at: inv.created_at, by: "seller", action: "offer", amount, note: "Private invite (Close a Deal)" },
        { at, by: "buyer", action: "accept", amount },
      ],
    })
    .select("id")
    .single();
  if (error || !offer) {
    if (error?.code === "23505") return { ok: false, error: "You already have an open offer on this business. Finish or withdraw it first." };
    return { ok: false, error: "Couldn't start the deal. Please try again." };
  }
  await c.admin.from("deal_invites").update({ status: "accepted", accepted_by: c.user.id, offer_id: offer.id }).eq("id", inv.id).eq("status", "open");
  const roomId = await ensureRoom(c.admin, offer.id as string);
  try {
    const emails = await getUserEmails(c.admin, [inv.seller_id as string]);
    const to = emails[inv.seller_id as string];
    if (to)
      await sendEmail(
        to,
        `Your private invite was accepted: ${l.title}`,
        `<p>The buyer accepted your invite for <b>${esc(String(l.title))}</b> at <b>${usd(amount)}</b>.</p>
         <p>Next: both accept the confidentiality terms in the private deal room, then sign the purchase agreement. The buyer pays Durqo, and you're paid after the handover.</p>
         <p><a href="${SITE}/dashboard/deals/${roomId}">Open the deal room</a></p>`
      );
  } catch (e) {
    console.error("[deal-invites] email failed:", e);
  }
  revalidatePath("/dashboard/seller/close-deal");
  return { ok: true, roomId: roomId ?? "" };
}
