"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";

const METHODS = ["passport", "national_id", "driving_license", "birth_certificate"] as const;
type Method = (typeof METHODS)[number];

const METHOD_LABEL: Record<Method, string> = {
  passport: "Passport",
  national_id: "National ID",
  driving_license: "Driving License",
  birth_certificate: "Birth Certificate",
};

// Called after the browser has already uploaded the document(s) straight
// to the private seller-verification Storage bucket (see
// verification.client.ts) — this just records the submission. It can
// NEVER set status to "verified" itself: that only ever happens from
// setVerificationStatus() in dashboard/admin/actions.ts, using the
// service-role client, after a human reviews the uploaded documents.
// legalName (KYC policy, Sep 2026): the name exactly as printed on the
// uploaded ID document — deliberately captured here rather than reused
// from profiles.full_name, since a seller can freely retype full_name
// from Account Settings at any time and it's never itself verified
// against anything. This is what an admin compares against a
// withdrawal request's payout_account_holder_name (side-by-side in
// AdminWithdrawalsTable.tsx — a manual review flag, never an automatic
// block) before approving a payout, per the site owner's explicit
// "seller-er verified name and payout account holder name match korte
// hobe" requirement.
export async function submitVerification(method: Method, documentPaths: string[], legalName: string) {
  if (!METHODS.includes(method)) throw new Error("Invalid verification method");
  if (documentPaths.length === 0) throw new Error("At least one document is required");
  const trimmedLegalName = legalName.trim();
  if (!trimmedLegalName) throw new Error("Your legal name (as shown on the ID) is required");

  const supabase = await createClient();
  if (!supabase) throw new Error("Backend not connected");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, legal_name, verification_status, verification_resubmit_allowed")
    .eq("id", user.id)
    .single();
  // Dec 17, 2026: a final ("no resubmit") rejection can't be resubmitted.
  // The database guard (migration 075) enforces this too.
  if (profile?.verification_status === "rejected" && profile.verification_resubmit_allowed === false) {
    throw new Error("Your verification can't be resubmitted. Please contact support@durqo.com if you have questions.");
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      verification_status: "pending",
      verification_method: method,
      verification_document_paths: documentPaths,
      verification_submitted_at: new Date().toISOString(),
      legal_name: trimmedLegalName,
    })
    .eq("id", user.id);
  if (error) throw new Error(error.message);

  // Dec 17, 2026: a full submission with new documents clears an earlier
  // "name only" resubmit request (admin-only column, so the service role
  // writes it), so the admin queue labels this one correctly.
  const adminDb = createAdminClient();
  if (adminDb) {
    await adminDb.from("profiles").update({ verification_resubmit_scope: "documents" }).eq("id", user.id);
  }
  await logActivity(adminDb, {
    kind: "verification_submitted",
    actorId: user.id,
    actorName: profile?.full_name ?? null,
    actorRole: "seller",
    subjectType: "user",
    subjectId: user.id,
    subjectLabel: profile?.full_name ?? null,
    title: `${profile?.full_name || "A seller"} submitted a ${METHOD_LABEL[method]} for identity verification`,
    details: `Legal name: ${trimmedLegalName}. ${documentPaths.length} document${documentPaths.length === 1 ? "" : "s"} uploaded.`,
    link: "/dashboard/admin/verification",
  });

  revalidatePath("/dashboard/seller/verification");

  // Best-effort notification emails — seller gets a confirmation, every
  // admin gets a heads-up to go review it. Failures here never block the
  // submission itself (sendEmail already swallows its own errors).
  const sellerName = profile?.full_name || "A seller";
  const sellerEmail = user.email;
  // Dec 17, 2026: tell admin when the legal name differs from the last one.
  const previousLegalName = ((profile?.legal_name as string | null) ?? "").trim();
  const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const hdrs = await headers();
  const host = hdrs.get("host");
  const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";

  if (sellerEmail) {
    await sendEmail(
      sellerEmail,
      "We've received your verification documents",
      `<p>Hi ${sellerName},</p>
       <p>Thanks for submitting your ${METHOD_LABEL[method]} for identity verification. Our team will review it and email you the outcome - this usually takes 1–2 business days.</p>
       <p>- Durqo</p>`
    );
  }
  // Nov 4, 2026 ("keu verification data submit korle admin er kache email
  // aschena... support@durqo.com"): this used to go to whichever accounts had
  // profiles.role = "admin" (so never to the support inbox). It now goes to
  // ADMIN_EMAIL like every other admin notification.
  await sendEmail(
    ADMIN_EMAIL,
    previousLegalName && previousLegalName !== trimmedLegalName
      ? `New seller verification request (legal name changed) - ${sellerName}`
      : `New seller verification request - ${sellerName}`,
    `<p>${sellerName} (${sellerEmail ?? "no email on file"}) submitted a ${METHOD_LABEL[method]} for identity verification.</p>
     <p>Legal name: ${escHtml(trimmedLegalName) || "Not given"}</p>${
       previousLegalName && previousLegalName !== trimmedLegalName
         ? `<p style="color:#B45309"><strong>Legal name changed</strong> from "${escHtml(previousLegalName)}" to "${escHtml(trimmedLegalName)}".</p>`
         : ""
     }
     <p><a href="${origin}/dashboard/admin/verification">Review it in the admin dashboard</a>.</p>`
  );

  return { ok: true };
}

// Dec 17, 2026 ("legal name correction korle documents resubmit korar
// dorkar nei"): when admin rejected only because the legal name didn't
// match (verification_resubmit_scope = "name"), the seller corrects the
// name and the documents already uploaded go back into review unchanged.
export async function resubmitLegalName(legalName: string) {
  const trimmed = legalName.trim().slice(0, 200);
  if (!trimmed) throw new Error("Enter your legal name exactly as it appears on the ID.");

  const supabase = await createClient();
  if (!supabase) throw new Error("Backend not connected");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, legal_name, verification_status, verification_resubmit_allowed, verification_resubmit_scope, verification_document_paths, verification_method")
    .eq("id", user.id)
    .single();
  if (!profile) throw new Error("Profile not found");
  const paths = (profile.verification_document_paths as string[] | null) ?? [];
  if (
    profile.verification_status !== "rejected" ||
    profile.verification_resubmit_allowed === false ||
    profile.verification_resubmit_scope !== "name" ||
    paths.length === 0
  ) {
    throw new Error("A name-only correction isn't available for your account. Please upload your documents instead.");
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      verification_status: "pending",
      verification_submitted_at: new Date().toISOString(),
      legal_name: trimmed,
    })
    .eq("id", user.id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/seller/verification");
  revalidatePath("/dashboard/admin/verification");

  await logActivity(null, {
    kind: "verification_name_corrected",
    actorId: user.id,
    actorName: (profile.full_name as string | null) ?? null,
    actorRole: "seller",
    subjectType: "user",
    subjectId: user.id,
    subjectLabel: (profile.full_name as string | null) ?? null,
    title: `${profile.full_name || "A seller"} corrected their legal name and sent verification back for review`,
    details: `Same documents as before. New legal name: "${trimmed}".`,
    link: "/dashboard/admin/verification",
  });

  const hdrs = await headers();
  const host = hdrs.get("host");
  const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const sellerName = profile.full_name || "A seller";
  if (user.email) {
    await sendEmail(
      user.email,
      "We've received your corrected legal name",
      `<p>Hi ${esc(sellerName)},</p>
       <p>Thanks for correcting your legal name. We'll review it together with the documents you already uploaded and email you the outcome - this usually takes 1–2 business days.</p>
       <p>- Durqo</p>`
    );
  }
  await sendEmail(
    ADMIN_EMAIL,
    `Legal name corrected for verification - ${sellerName}`,
    `<p>${esc(sellerName)} (${esc(user.email ?? "no email on file")}) corrected their legal name after a name-mismatch rejection. Their documents were not re-uploaded.</p>
     <p>Previous legal name: ${esc((profile.legal_name as string | null) ?? "Not given")}<br/>New legal name: ${esc(trimmed)}</p>
     <p><a href="${origin}/dashboard/admin/verification">Review it in the admin dashboard</a>.</p>`
  );
  return { ok: true };
}
