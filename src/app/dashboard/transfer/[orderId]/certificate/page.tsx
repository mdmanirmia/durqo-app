import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { requireSession } from "@/lib/auth/require-session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureCertificate } from "@/lib/certificate.server";
import { buildCertificate, CERT_VERSION } from "@/lib/certificate";
import PrintButton from "@/components/deals/PrintButton";

// Step 18 (Dec 26, 2026): transfer certificate for a completed sale. For the
// buyer, the seller and Durqo admins; print or save as PDF.
export const dynamic = "force-dynamic";
export const metadata = { title: "Certificate of Transfer | Durqo", robots: { index: false, follow: false } };

export default async function CertificatePage({ params }: { params: Promise<{ orderId: string }> }) {
  await requireSession();
  const { orderId } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!admin || !user) notFound();
  const { data: o } = await admin.from("orders").select("buyer_id, seller_id").eq("id", orderId).maybeSingle();
  if (!o) notFound();
  let allowed = o.buyer_id === user.id || o.seller_id === user.id;
  if (!allowed) {
    const { data: p } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    allowed = p?.role === "admin";
  }
  if (!allowed) notFound();
  const cert = await ensureCertificate(admin, orderId);
  if (!cert) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-ink-soft">
        The certificate is issued once the buyer has approved the handover. <Link href={`/dashboard/transfer/${orderId}`} className="font-semibold text-brand-strong">Back to the Transfer Room</Link>
      </main>
    );
  }
  const { title, lines } = buildCertificate(cert.input);

  return (
    <main className="min-h-screen bg-paper py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-3xl px-4">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href={`/dashboard/transfer/${orderId}`} className="text-sm font-semibold text-brand-strong hover:underline">Back to the Transfer Room</Link>
          <PrintButton />
        </div>
        <article className="rounded-2xl border-4 border-double border-brand/40 bg-paper-raised p-10 text-center text-ink print:border-brand">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-strong">Durqo · durqo.com</p>
          <h1 className="mt-3 font-serif text-3xl">{title}</h1>
          <BadgeCheck className="mx-auto mt-3 text-brand-strong" size={34} />
          <div className="mx-auto mt-5 max-w-xl space-y-3 text-left text-[15px] leading-7">
            {lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          {!cert.intact && <p className="mt-4 font-semibold text-danger">Warning: this certificate&rsquo;s text does not match its record.</p>}
          <div className="mx-auto mt-8 max-w-xl border-t border-rule pt-4 text-left text-xs leading-5 text-ink-soft">
            <p>Certificate code <b className="text-ink">{cert.verifyCode}</b> · Reference {cert.input.reference} · Issued {new Date(cert.issuedAt).toISOString().slice(0, 10)} · Template {CERT_VERSION}</p>
            <p className="break-all">Fingerprint (SHA-256): {cert.textHash}</p>
            <p>Check it at durqo.com/verify/{cert.verifyCode}. If the fingerprint matches, this certificate has not been changed.</p>
          </div>
        </article>
      </div>
    </main>
  );
}
