"use client";

import { createClient } from "@/lib/supabase/client";
import { sanitizeFileName } from "@/lib/sanitize-filename";

const STORAGE_BUCKET = "seller-verification";

export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";

export interface MyVerification {
  status: VerificationStatus;
  method: string | null;
  submittedAt: string | null;
  // 2026-09-13: set by an admin's Reject decision (setVerificationStatus in
  // dashboard/admin/actions.ts) so a seller can see why without having to
  // dig up the notification email.
  rejectionReason: string | null;
  // Dec 17, 2026 (migration 075): ticked reasons, and whether a rejected
  // seller may submit again (false = final rejection).
  rejectionReasons: string[];
  resubmitAllowed: boolean;
  // Dec 17, 2026 (migration 076): "name" = only correct the legal name.
  resubmitScope: "documents" | "name";
  legalName: string | null;
}

export async function getMyVerification(): Promise<MyVerification | null> {
  const supabase = createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("verification_status, verification_method, verification_submitted_at, verification_rejection_reason, verification_rejection_reasons, verification_resubmit_allowed, verification_resubmit_scope, legal_name")
    .eq("id", user.id)
    .single();

  if (!data) return null;
  return {
    status: (data.verification_status as VerificationStatus) ?? "unverified",
    method: data.verification_method,
    submittedAt: data.verification_submitted_at,
    rejectionReason: (data.verification_rejection_reason as string | null) ?? null,
    rejectionReasons: (data.verification_rejection_reasons as string[] | null) ?? [],
    resubmitAllowed: data.verification_resubmit_allowed !== false,
    resubmitScope: data.verification_resubmit_scope === "name" ? "name" : "documents",
    legalName: (data.legal_name as string | null) ?? null,
  };
}

// Uploads each file straight to the private seller-verification bucket
// under the signed-in user's own uid — the only path RLS lets them write
// to (see supabase/migrations/007_seller_verification.sql). Returns the
// storage paths so the caller can hand them to the submitVerification
// Server Action, which records the submission and sends the notification
// emails server-side.
export async function uploadVerificationDocuments(files: File[]): Promise<string[]> {
  const supabase = createClient();
  if (!supabase) throw new Error("Backend not connected");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const paths: string[] = [];
  for (const file of files) {
    // 2026-09-19: same filename-sanitization fix applied to the
    // listing-proofs uploads (sanitize-filename.ts) — a raw original
    // filename with URL-reserved characters can break how this path later
    // gets resolved, so it's sanitized here too for consistency even though
    // this bucket serves signed URLs rather than public ones.
    const path = `${user.id}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file);
    if (error) throw new Error(`Upload failed: ${error.message}`);
    paths.push(path);
  }
  return paths;
}
