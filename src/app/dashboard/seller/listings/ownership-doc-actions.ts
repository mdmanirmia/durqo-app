"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { DOC_TYPE_LABEL, docFileError, docPath, isDocType } from "@/lib/ownership-docs";

// 26 Dec 2026 (owner): the seller uploads ownership documents privately
// (bucket ownership-docs has no storage policies: only the server reads or
// writes it). An admin compares the name with the seller's verified ID.

const BUCKET = "ownership-docs";
type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function mine(listingId: string) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: l } = await admin.from("listings").select("id, title, seller_id, is_form_draft").eq("id", listingId).maybeSingle();
  if (!l || l.seller_id !== user.id) return null;
  return { admin, user, listing: l };
}

export async function requestOwnershipDocUpload(listingId: string, name: string, size: number): Promise<R<{ docId: string; path: string; token: string }>> {
  const c = await mine(listingId);
  if (!c) return { ok: false, error: "Listing not found." };
  const err = docFileError(name, size);
  if (err) return { ok: false, error: err };
  const { count } = await c.admin.from("listing_ownership_docs").select("id", { count: "exact", head: true }).eq("listing_id", listingId).eq("status", "pending");
  if ((count ?? 0) >= 10) return { ok: false, error: "You have 10 documents waiting for review. Durqo will review them first." };
  const docId = randomUUID();
  const path = docPath(listingId, docId, name);
  const { data, error } = await c.admin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't start the upload. Please try again." };
  return { ok: true, docId, path, token: data.token };
}

export async function registerOwnershipDoc(listingId: string, docId: string, name: string, size: number, docType: string, note: string): Promise<R> {
  const c = await mine(listingId);
  if (!c) return { ok: false, error: "Listing not found." };
  if (!isDocType(docType)) return { ok: false, error: "Choose what kind of document this is." };
  const err = docFileError(name, size);
  if (err) return { ok: false, error: err };
  const path = docPath(listingId, docId, name);
  const { data: found } = await c.admin.storage.from(BUCKET).list(listingId, { search: path.split("/")[1] });
  if (!found?.some((f) => `${listingId}/${f.name}` === path)) return { ok: false, error: "The upload didn't finish. Please try again." };
  const { error } = await c.admin.from("listing_ownership_docs").insert({
    id: docId,
    listing_id: listingId,
    seller_id: c.user.id,
    path,
    name: name.slice(0, 200),
    doc_type: docType,
    size_bytes: size,
    note: note.trim().slice(0, 500) || null,
  });
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  await sendEmail(
    ADMIN_EMAIL,
    `Ownership document to review: ${c.listing.title}`,
    `<p>The seller of <b>${esc(String(c.listing.title))}</b> uploaded an ownership document: ${DOC_TYPE_LABEL[docType]}.</p>
     <p>Check the name matches their verified ID, then record it under Business ownership.</p>
     ${c.listing.is_form_draft ? "<p><i>Sent from the Add New Business form: the listing appears in Listings once the seller submits it.</i></p>" : ""}
     <p><a href="https://www.durqo.com/dashboard/admin/listings/${listingId}/edit#verification">Open the listing</a></p>`
  );
  revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
  return { ok: true };
}

export async function removeOwnershipDoc(listingId: string, docId: string): Promise<R> {
  const c = await mine(listingId);
  if (!c) return { ok: false, error: "Listing not found." };
  const { error } = await c.admin.from("listing_ownership_docs").update({ status: "removed" }).eq("id", docId).eq("listing_id", listingId).eq("status", "pending");
  if (error) return { ok: false, error: "Couldn't remove it." };
  revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
  return { ok: true };
}
