"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { esc } from "@/lib/listing-action-email";
import { docFileError } from "@/lib/ownership-docs";
import { FUNDS_DOC_LABEL, FUNDS_VALID_DAYS, fundsPath, isFundsDocKind } from "@/lib/funds";

// Step 17 (26 Dec 2026): proof of funds. Private bucket, server-only table.
// The file is deleted from storage as soon as an admin decides; only the
// result ("funds of at least $X until <date>") is kept.

const BUCKET = "funds-proofs";
type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function me() {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { admin, user } : null;
}

async function asAdmin() {
  const c = await me();
  if (!c) return null;
  const { data: p } = await c.admin.from("profiles").select("role").eq("id", c.user.id).maybeSingle();
  return p?.role === "admin" ? c : null;
}

export async function requestFundsUpload(name: string, size: number): Promise<R<{ proofId: string; path: string; token: string }>> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const err = docFileError(name, size);
  if (err) return { ok: false, error: err };
  const { count } = await c.admin.from("buyer_funds_proofs").select("id", { count: "exact", head: true }).eq("buyer_id", c.user.id).eq("status", "pending");
  if ((count ?? 0) >= 3) return { ok: false, error: "You have 3 documents waiting for review. Durqo will review them first." };
  const proofId = randomUUID();
  const path = fundsPath(c.user.id, proofId, name);
  const { data, error } = await c.admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't start the upload. Please try again." };
  return { ok: true, proofId, path, token: data.token };
}

export async function registerFundsProof(proofId: string, name: string, size: number, kind: string, declared: number, note: string): Promise<R> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  if (!isFundsDocKind(kind)) return { ok: false, error: "Choose what kind of document this is." };
  const err = docFileError(name, size);
  if (err) return { ok: false, error: err };
  const amount = Number(declared);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter the amount (in US dollars) the document shows." };
  const path = fundsPath(c.user.id, proofId, name);
  const { data: found } = await c.admin.storage.from(BUCKET).list(c.user.id, { search: path.split("/")[1] });
  if (!found?.some((f) => `${c.user.id}/${f.name}` === path)) return { ok: false, error: "The upload didn't finish. Please try again." };
  const { error } = await c.admin.from("buyer_funds_proofs").insert({
    id: proofId,
    buyer_id: c.user.id,
    path,
    name: name.slice(0, 200),
    size_bytes: size,
    doc_kind: kind,
    declared_amount_usd: Math.round(amount * 100) / 100,
    note: note.trim().slice(0, 500) || null,
  });
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  await sendEmail(
    ADMIN_EMAIL,
    "Proof of funds to review",
    `<p>A buyer uploaded proof of funds (${FUNDS_DOC_LABEL[kind]}, about $${Math.round(amount).toLocaleString("en-US")}).</p>
     <p><a href="https://www.durqo.com/dashboard/admin/funds">Review it</a></p>`
  );
  revalidatePath("/dashboard/buyer/funds");
  return { ok: true };
}

export async function removeFundsProof(proofId: string): Promise<R> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const { data: p } = await c.admin.from("buyer_funds_proofs").select("id, path, status").eq("id", proofId).eq("buyer_id", c.user.id).maybeSingle();
  if (!p || p.status !== "pending") return { ok: false, error: "Only a document waiting for review can be removed." };
  await c.admin.storage.from(BUCKET).remove([p.path as string]);
  await c.admin.from("buyer_funds_proofs").update({ status: "removed", file_deleted_at: new Date().toISOString() }).eq("id", proofId);
  revalidatePath("/dashboard/buyer/funds");
  return { ok: true };
}

export async function openFundsProof(proofId: string): Promise<R<{ url: string }>> {
  const c = await asAdmin();
  if (!c) return { ok: false, error: "Admins only." };
  const { data: p } = await c.admin.from("buyer_funds_proofs").select("path, file_deleted_at").eq("id", proofId).maybeSingle();
  if (!p || p.file_deleted_at) return { ok: false, error: "The file is no longer stored." };
  const { data, error } = await c.admin.storage.from(BUCKET).createSignedUrl(p.path as string, 300);
  if (error || !data) return { ok: false, error: "Couldn't open it." };
  return { ok: true, url: data.signedUrl };
}

async function decide(proofId: string, patch: Record<string, unknown>, subject: string, body: string): Promise<R> {
  const c = await asAdmin();
  if (!c) return { ok: false, error: "Admins only." };
  const { data: p } = await c.admin.from("buyer_funds_proofs").select("id, path, buyer_id, status").eq("id", proofId).maybeSingle();
  if (!p || p.status !== "pending") return { ok: false, error: "This document was already reviewed." };
  const at = new Date().toISOString();
  const { error } = await c.admin
    .from("buyer_funds_proofs")
    .update({ ...patch, reviewed_by: c.user.id, reviewed_at: at })
    .eq("id", proofId)
    .eq("status", "pending");
  if (error) return { ok: false, error: error.message };
  // Privacy: the statement itself isn't kept once it has been reviewed.
  const { error: rmErr } = await c.admin.storage.from(BUCKET).remove([p.path as string]);
  if (!rmErr) await c.admin.from("buyer_funds_proofs").update({ file_deleted_at: at }).eq("id", proofId);
  try {
    const emails = await getUserEmails(c.admin, [p.buyer_id as string]);
    const to = emails[p.buyer_id as string];
    if (to) await sendEmail(to, subject, `${body}<p><a href="https://www.durqo.com/dashboard/buyer/funds">See your proof of funds</a></p>`);
  } catch (err) {
    console.error("[funds] email failed:", err);
  }
  revalidatePath("/dashboard/admin/funds");
  return { ok: true };
}

export async function verifyFundsProof(proofId: string, amountUsd: number, note: string): Promise<R> {
  const amount = Number(amountUsd);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter the amount you confirmed, in US dollars." };
  const until = new Date(Date.now() + FUNDS_VALID_DAYS * 86400000);
  return decide(
    proofId,
    { status: "verified", verified_amount_usd: Math.round(amount * 100) / 100, expires_at: until.toISOString(), review_note: note.trim().slice(0, 500) || null },
    "Your funds are verified on Durqo",
    `<p>Durqo checked your proof of funds. Sellers who receive your offers will see <b>Funds verified up to $${Math.round(amount).toLocaleString("en-US")}</b> until ${until.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.</p>
     <p>The document itself has been deleted from Durqo.</p>`
  );
}

export async function rejectFundsProof(proofId: string, reason: string): Promise<R> {
  const r = reason.trim();
  if (r.length < 5) return { ok: false, error: "Write a short reason the buyer will see." };
  return decide(
    proofId,
    { status: "rejected", review_note: r.slice(0, 500) },
    "Your proof of funds couldn't be confirmed",
    `<p>Durqo couldn't confirm the document you uploaded: <i>${esc(r)}</i></p><p>You can upload another one. The document has been deleted from Durqo.</p>`
  );
}
