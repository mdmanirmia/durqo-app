"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { esc } from "@/lib/listing-action-email";
import {
  OFFER_HOURS,
  PAY_DAYS,
  canTake,
  counterAmountError,
  hoursFromNow,
  offerAmountError,
  type OfferAction,
  type OfferRow,
  type Side,
} from "@/lib/offers";

// Step 12 (26 Dec 2026): offers. Every write is checked here and done with
// the server's own access (the table only lets the two people read).

type Result = { ok: true; message?: string } | { ok: false; error: string; needsId?: boolean };

const SITE = "https://www.durqo.com";
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

async function me() {
  const supabase = await createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

async function notify(admin: NonNullable<ReturnType<typeof createAdminClient>>, userId: string, subject: string, body: string) {
  try {
    const emails = await getUserEmails(admin, [userId]);
    if (emails[userId]) await sendEmail(emails[userId], subject, `${body}<p><a href="${SITE}/dashboard/offers">Open your offers</a></p>`);
  } catch (err) {
    console.error("[offers] email failed:", err);
  }
}

export async function makeOffer(listingId: string, amountRaw: number, messageRaw: string): Promise<Result> {
  const user = await me();
  if (!user) return { ok: false, error: "Please log in to make an offer." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Offers aren't available right now." };

  const { data: l } = await admin
    .from("listings")
    .select("id, title, slug, seller_id, price, discounted_price, status")
    .eq("id", listingId)
    .maybeSingle();
  if (!l || l.status !== "published") return { ok: false, error: "This listing isn't available." };
  if (l.seller_id === user.id) return { ok: false, error: "You can't make an offer on your own listing." };
  const asking = Number(l.discounted_price ?? l.price);
  const amount = Number(amountRaw);
  const err = offerAmountError(amount, asking);
  if (err) return { ok: false, error: err };

  const now = Date.now();
  // An earlier open offer that ran out of time no longer blocks a new one.
  await admin
    .from("listing_offers")
    .update({ status: "expired", updated_at: new Date(now).toISOString() })
    .eq("listing_id", listingId)
    .eq("buyer_id", user.id)
    .eq("status", "open")
    .lt("expires_at", new Date(now).toISOString());

  const message = messageRaw.trim().slice(0, 1000) || null;
  const { error } = await admin.from("listing_offers").insert({
    listing_id: listingId,
    buyer_id: user.id,
    seller_id: l.seller_id,
    amount,
    asking_price: asking,
    proposed_by: "buyer",
    message,
    expires_at: hoursFromNow(now, OFFER_HOURS),
    history: [{ at: new Date(now).toISOString(), by: "buyer", action: "offer", amount, note: message ?? undefined }],
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "You already have an offer on this listing. See it under Offers in your dashboard." };
    return { ok: false, error: "Couldn't send the offer. Please try again." };
  }
  await notify(
    admin,
    l.seller_id as string,
    `New offer: ${usd(amount)} for ${l.title}`,
    `<p>A buyer offered <b>${usd(amount)}</b> for <b>${esc(String(l.title))}</b> (asking ${usd(asking)}).</p>
     ${message ? `<p><i>${esc(message)}</i></p>` : ""}
     <p>You can accept, make a counter-offer or decline. The offer stays open for ${OFFER_HOURS} hours.</p>`
  );
  revalidatePath("/dashboard/buyer/offers");
  revalidatePath("/dashboard/seller/offers");
  return { ok: true, message: `Offer sent. The seller has ${OFFER_HOURS} hours to answer; we'll email you.` };
}

export async function respondToOffer(offerId: string, action: OfferAction, counterRaw?: number): Promise<Result> {
  const user = await me();
  if (!user) return { ok: false, error: "Please log in again." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Offers aren't available right now." };

  const { data } = await admin.from("listing_offers").select("*").eq("id", offerId).maybeSingle();
  const o = data as (OfferRow & { amount: string | number; asking_price: string | number }) | null;
  if (!o) return { ok: false, error: "Offer not found." };
  const side: Side | null = o.buyer_id === user.id ? "buyer" : o.seller_id === user.id ? "seller" : null;
  if (!side) return { ok: false, error: "Offer not found." };
  const now = Date.now();
  const offer = { ...o, amount: Number(o.amount), asking_price: Number(o.asking_price) };
  if (!canTake(offer, side, action, now)) return { ok: false, error: "This offer can't be changed any more. It may have expired or been answered." };

  const { data: l } = await admin.from("listings").select("title, status").eq("id", o.listing_id).maybeSingle();
  if (!l || l.status !== "published") return { ok: false, error: "This listing is no longer available." };
  const title = esc(String(l.title));
  const other = side === "buyer" ? o.seller_id : o.buyer_id;
  const at = new Date(now).toISOString();
  const history = [...(o.history ?? [])];
  let update: Record<string, unknown>;
  let subject: string;
  let body: string;

  if (action === "accept") {
    // Owner decision: ID is required for both sides when a deal starts.
    // The one accepting must be verified now; the buyer must be verified
    // before paying (checked again at checkout).
    const { data: p } = await admin.from("profiles").select("is_verified").eq("id", user.id).maybeSingle();
    if (!p?.is_verified) {
      return { ok: false, needsId: true, error: "Verify your ID before accepting an offer. It's required for both sides when a deal starts." };
    }
    history.push({ at, by: side, action: "accept", amount: offer.amount });
    update = { status: "accepted", accepted_at: at, pay_by: hoursFromNow(now, PAY_DAYS * 24), history };
    subject = `Offer accepted: ${usd(offer.amount)} for ${l.title}`;
    body =
      side === "seller"
        ? `<p>The seller accepted your offer of <b>${usd(offer.amount)}</b> for <b>${title}</b>.</p>
           <p>You have ${PAY_DAYS} days to pay at this price. Your ID must be verified before paying, if it isn't already.</p>
           <p>You can now open a private deal room with the seller for documents and questions: <a href="${SITE}/dashboard/deals/offer/${o.id}">open the deal room</a>.</p>`
        : `<p>The buyer accepted your price of <b>${usd(offer.amount)}</b> for <b>${title}</b>. They have ${PAY_DAYS} days to pay.</p>
           <p>Share documents and answer questions in the private deal room: <a href="${SITE}/dashboard/deals/offer/${o.id}">open the deal room</a>.</p>`;
  } else if (action === "decline") {
    history.push({ at, by: side, action: "decline", amount: offer.amount });
    update = { status: "declined", history };
    subject = `Offer declined for ${l.title}`;
    body = `<p>The ${side} declined the offer of <b>${usd(offer.amount)}</b> for <b>${title}</b>.</p>`;
  } else if (action === "withdraw") {
    history.push({ at, by: side, action: "withdraw", amount: offer.amount });
    update = { status: "withdrawn", history };
    subject = `Offer withdrawn for ${l.title}`;
    body = `<p>The buyer withdrew their offer of <b>${usd(offer.amount)}</b> for <b>${title}</b>.</p>`;
  } else {
    const amount = Number(counterRaw);
    const err = counterAmountError(amount, offer.amount, offer.asking_price);
    if (err) return { ok: false, error: err };
    history.push({ at, by: side, action: "counter", amount });
    update = { amount, proposed_by: side, expires_at: hoursFromNow(now, OFFER_HOURS), history };
    subject = `Counter-offer: ${usd(amount)} for ${l.title}`;
    body = `<p>The ${side} made a counter-offer of <b>${usd(amount)}</b> for <b>${title}</b>. It stays open for ${OFFER_HOURS} hours.</p>`;
  }

  const { error } = await admin
    .from("listing_offers")
    .update({ ...update, updated_at: at })
    .eq("id", offerId)
    .eq("status", "open")
    .eq("proposed_by", o.proposed_by)
    .eq("amount", offer.amount);
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  await notify(admin, other, subject, body);
  revalidatePath("/dashboard/buyer/offers");
  revalidatePath("/dashboard/seller/offers");
  return { ok: true };
}
