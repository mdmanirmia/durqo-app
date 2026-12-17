"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";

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
    .select("full_name, verification_status, verification_resubmit_allowed")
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

  revalidatePath("/dashboard/seller/verification");

  // Best-effort notification emails — seller gets a confirmation, every
  // admin gets a heads-up to go review it. Failures here never block the
  // submission itself (sendEmail already swallows its own errors).
  const sellerName = profile?.full_name || "A seller";
  const sellerEmail = user.email;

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
    `New seller verification request - ${sellerName}`,
    `<p>${sellerName} (${sellerEmail ?? "no email on file"}) submitted a ${METHOD_LABEL[method]} for identity verification.</p>
     <p>Legal name: ${trimmedLegalName.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) || "Not given"}</p>
     <p><a href="${origin}/dashboard/admin/verification">Review it in the admin dashboard</a>.</p>`
  );

  return { ok: true };
}
