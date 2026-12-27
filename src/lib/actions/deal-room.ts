"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { roomContext } from "@/lib/deal-room.server";
import { NDA_VERSION, cleanLegalName, fileError, filePath } from "@/lib/deal-room";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { esc } from "@/lib/listing-action-email";
import { headers } from "next/headers";
import { createAgreement, loadAgreement } from "@/lib/agreement.server";
import { signatureMatches } from "@/lib/agreement";

// Step 14 (26 Dec 2026): private document room actions. Every action checks
// the caller is the buyer or the seller of this room (admins can read only),
// and everything that matters is written to deal_room_log.

const BUCKET = "deal-room";
const OPEN_LINK_SECONDS = 300;
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

type Ctx = NonNullable<Awaited<ReturnType<typeof roomContext>>>;

async function tellOther(ctx: Ctx, subject: string, body: string) {
  try {
    const other = ctx.side === "buyer" ? ctx.room.seller_id : ctx.room.buyer_id;
    const emails = await getUserEmails(ctx.admin, [other as string]);
    const to = emails[other as string];
    if (to) await sendEmail(to, subject, `${body}<p><a href="https://www.durqo.com/dashboard/deals/${ctx.room.id}">Open the private deal room</a></p>`);
  } catch (err) {
    console.error("[deal-room] email failed:", err);
  }
}

async function log(ctx: Ctx, action: string, fileId: string | null = null) {
  await ctx.admin.from("deal_room_log").insert({ room_id: ctx.room.id, user_id: ctx.user.id, action, file_id: fileId });
}

async function participant(roomId: string, needOpen = true): Promise<Ctx | string> {
  const ctx = await roomContext(roomId);
  if (!ctx || ctx.side === "admin") return "Deal room not found.";
  if (needOpen && ctx.access !== "open") return "The deal room isn't open yet.";
  return ctx;
}

export async function acceptRoomNda(roomId: string, legalNameInput: string): Promise<Result> {
  const ctx = await participant(roomId, false);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  if (ctx.access === "offer_not_active") return { ok: false, error: "This offer is no longer active." };
  if (ctx.access === "needs_id") return { ok: false, error: "Both of you need a verified ID first." };
  if (ctx.nda.has(ctx.user.id)) return { ok: true };
  // The legal name from the ID check when Durqo has it; otherwise the name typed here.
  const fromId = (ctx.people.get(ctx.user.id)?.legal_name as string | null) ?? null;
  const legalName = cleanLegalName(fromId ?? legalNameInput);
  if (!legalName) return { ok: false, error: "Type your full legal name, exactly as on your ID." };
  const { error } = await ctx.admin.from("deal_room_ndas").insert({ room_id: ctx.room.id, user_id: ctx.user.id, legal_name: legalName, nda_version: NDA_VERSION });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't save. Please try again." };
  await log(ctx, "nda_accepted");
  await tellOther(ctx, "Deal room: confidentiality terms accepted", `<p>The ${ctx.side} accepted the confidentiality terms for your deal room.</p>`);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

export async function requestRoomUpload(roomId: string, name: string, size: number): Promise<Result<{ fileId: string; path: string; token: string }>> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const err = fileError(name, size);
  if (err) return { ok: false, error: err };
  const fileId = randomUUID();
  const path = filePath(ctx.room.id as string, fileId, name);
  const { data, error } = await ctx.admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't start the upload. Please try again." };
  return { ok: true, fileId, path, token: data.token };
}

export async function registerRoomFile(roomId: string, fileId: string, name: string, size: number, contentType: string, note: string): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const err = fileError(name, size);
  if (err) return { ok: false, error: err };
  const path = filePath(ctx.room.id as string, fileId, name);
  // The file must really be in the room's private folder before it's listed.
  const { data: found } = await ctx.admin.storage.from(BUCKET).list(ctx.room.id as string, { search: path.split("/")[1] });
  if (!found?.some((f) => `${ctx.room.id}/${f.name}` === path)) return { ok: false, error: "The upload didn't finish. Please try again." };
  const { error } = await ctx.admin.from("deal_room_files").insert({
    id: fileId,
    room_id: ctx.room.id,
    uploaded_by: ctx.user.id,
    path,
    name: name.slice(0, 200),
    size_bytes: size,
    content_type: contentType.slice(0, 100) || null,
    note: note.trim().slice(0, 500) || null,
  });
  if (error) return { ok: false, error: "Couldn't save the file. Please try again." };
  await log(ctx, "file_uploaded", fileId);
  await tellOther(ctx, "Deal room: new document", `<p>The ${ctx.side} added <b>${esc(name)}</b> to your private deal room.</p>`);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

export async function openRoomFile(roomId: string, fileId: string): Promise<Result<{ url: string }>> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const { data: f } = await ctx.admin.from("deal_room_files").select("id, path, name").eq("id", fileId).eq("room_id", ctx.room.id).is("removed_at", null).maybeSingle();
  if (!f) return { ok: false, error: "File not found." };
  const { data, error } = await ctx.admin.storage.from(BUCKET).createSignedUrl(f.path as string, OPEN_LINK_SECONDS, { download: f.name as string });
  if (error || !data) return { ok: false, error: "Couldn't open the file. Please try again." };
  await log(ctx, "file_opened", fileId);
  return { ok: true, url: data.signedUrl };
}

export async function removeRoomFile(roomId: string, fileId: string): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const { data: f } = await ctx.admin.from("deal_room_files").select("id, uploaded_by").eq("id", fileId).eq("room_id", ctx.room.id).is("removed_at", null).maybeSingle();
  if (!f || f.uploaded_by !== ctx.user.id) return { ok: false, error: "You can only remove files you added." };
  // Hidden from the room; the stored copy and the record of who opened it stay for Durqo's records.
  await ctx.admin.from("deal_room_files").update({ removed_at: new Date().toISOString() }).eq("id", fileId);
  await log(ctx, "file_removed", fileId);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

export async function askRoomQuestion(roomId: string, question: string): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const q = question.trim();
  if (q.length < 3) return { ok: false, error: "Write your question." };
  const { error } = await ctx.admin.from("deal_room_questions").insert({ room_id: ctx.room.id, asked_by: ctx.user.id, question: q.slice(0, 2000) });
  if (error) return { ok: false, error: "Couldn't send. Please try again." };
  await log(ctx, "question_asked");
  await tellOther(ctx, "Deal room: new question", `<p>The ${ctx.side} asked:</p><p><i>${esc(q.slice(0, 500))}</i></p>`);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

export async function answerRoomQuestion(roomId: string, questionId: string, answer: string): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const a = answer.trim();
  if (a.length < 1) return { ok: false, error: "Write your answer." };
  const { data: q } = await ctx.admin.from("deal_room_questions").select("id, asked_by, answer").eq("id", questionId).eq("room_id", ctx.room.id).maybeSingle();
  if (!q) return { ok: false, error: "Question not found." };
  if (q.asked_by === ctx.user.id) return { ok: false, error: "The other side answers your questions." };
  if (q.answer) return { ok: false, error: "This question already has an answer." };
  const { error } = await ctx.admin
    .from("deal_room_questions")
    .update({ answer: a.slice(0, 4000), answered_by: ctx.user.id, answered_at: new Date().toISOString() })
    .eq("id", questionId)
    .is("answer", null);
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  await log(ctx, "question_answered");
  await tellOther(ctx, "Deal room: your question was answered", `<p>The ${ctx.side} answered your question in the deal room.</p>`);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

// ---- Step 15 (26 Dec 2026): digital purchase agreement --------------------

export async function prepareAgreement(roomId: string): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  const r = await createAgreement(ctx.admin, ctx.room.id as string);
  if (!r.ok) return r;
  await log(ctx, "agreement_created");
  await tellOther(ctx, "Deal room: the purchase agreement is ready", `<p>The purchase agreement for your deal is ready to read and sign.</p>`);
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}

export async function signAgreement(roomId: string, typedName: string, consent: boolean): Promise<Result> {
  const ctx = await participant(roomId);
  if (typeof ctx === "string") return { ok: false, error: ctx };
  if (!consent) return { ok: false, error: "Tick the box to confirm you agree to sign electronically." };
  const agreement = await loadAgreement(ctx.admin, ctx.room.id as string);
  if (!agreement) return { ok: false, error: "The agreement hasn't been prepared yet." };
  if (!agreement.intact) return { ok: false, error: "This agreement can't be signed: its text doesn't match its record. Please contact Durqo." };
  const role = ctx.side as "buyer" | "seller";
  const legal = role === "buyer" ? agreement.input.buyerName : agreement.input.sellerName;
  if (!signatureMatches(typedName, legal)) return { ok: false, error: `Type your full legal name exactly as it appears in the agreement: ${legal}` };
  if (agreement.signatures.some((s) => s.role === role)) return { ok: true };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  const { error } = await ctx.admin.from("deal_agreement_signatures").insert({
    agreement_id: agreement.id,
    user_id: ctx.user.id,
    role,
    typed_name: typedName.replace(/\s+/g, " ").trim().slice(0, 200),
    ip,
    user_agent: (h.get("user-agent") ?? "").slice(0, 400) || null,
  });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't save your signature. Please try again." };
  await log(ctx, "agreement_signed");
  const both = agreement.signatures.length + 1 >= 2;
  await tellOther(
    ctx,
    both ? "Deal room: the purchase agreement is signed by both sides" : "Deal room: please sign the purchase agreement",
    both
      ? `<p>Both sides have signed the purchase agreement (code ${agreement.verifyCode}). ${role === "seller" ? "The buyer can now pay at the agreed price." : ""}</p>`
      : `<p>The ${role} signed the purchase agreement. Please read and sign it in the deal room.</p>`
  );
  revalidatePath(`/dashboard/deals/${roomId}`);
  return { ok: true };
}
