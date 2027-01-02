"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { missingCertificateNames } from "@/lib/certificate.server";

// 2 Jan 2027 (owner): a buyer or seller with no legal name on file confirms
// it here before the Certificate of Transfer is issued. Once the certificate
// is issued its text can't change, so the name is asked for first.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function confirmCertificateName(orderId: string, raw: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 120) return { ok: false, error: "Enter your full legal name (3 to 120 characters)." };
  if (!/\p{L}/u.test(name) || /[<>{}@\d]/.test(name)) return { ok: false, error: "Use letters only, as on your government ID." };
  if (!name.includes(" ")) return { ok: false, error: "Enter your first and last name, as on your government ID." };
  const supabase = await createClient();
  const admin = createAdminClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!admin || !user) return { ok: false, error: "Please log in again." };
  const missing = await missingCertificateNames(admin, orderId);
  if (!missing) return { ok: false, error: "The certificate is issued once the sale is complete." };
  const role = user.id === missing.buyerId ? "buyer" : user.id === missing.sellerId ? "seller" : null;
  if (!role) return { ok: false, error: "Only the buyer and the seller can confirm a name." };
  if (!missing[role]) return { ok: false, error: "Your legal name is already on file for this certificate." };
  const { data: done } = await admin.from("transfer_certificates").select("order_id").eq("order_id", orderId).maybeSingle();
  if (done) return { ok: false, error: "The certificate has already been issued." };
  const { error } = await admin.from("transfer_certificate_names").insert({ order_id: orderId, user_id: user.id, legal_name: name });
  if (error) return { ok: false, error: error.code === "23505" ? "Your name is already saved." : "Couldn't save. Please try again." };

  // The other side still has to confirm theirs: tell them once, now.
  const other = role === "buyer" ? "seller" : "buyer";
  if (missing[other]) {
    const otherId = other === "buyer" ? missing.buyerId : missing.sellerId;
    const to = (await getUserEmails(admin, [otherId]))[otherId];
    const { data: o } = await admin.from("orders").select("listings(title)").eq("id", orderId).maybeSingle();
    const title = ((o?.listings as { title?: string } | null)?.title as string) ?? "your sale";
    if (to) {
      await sendEmail(
        to,
        `Confirm your legal name for the Certificate of Transfer: ${title}`,
        `<p>The ${role} of <b>${esc(title)}</b> has confirmed their legal name. Durqo issues the Certificate of Transfer as soon as you confirm yours.</p>
         <p>Enter your full name exactly as on your government ID. It appears on the certificate and can't be changed after it is issued.</p>
         <p><a href="https://www.durqo.com/dashboard/transfer/${orderId}/certificate">Confirm your name</a></p><p>- Durqo</p>`
      );
    }
  }
  revalidatePath(`/dashboard/transfer/${orderId}/certificate`);
  return { ok: true };
}
