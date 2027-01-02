import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { requireSession } from "@/lib/auth/require-session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureCertificate, missingCertificateNames } from "@/lib/certificate.server";
import NameForm from "./NameForm";
import { buildCertificate, CERT_VERSION } from "@/lib/certificate";
import PrintButton from "@/components/deals/PrintButton";
import CertificateSheet from "@/components/deals/CertificateSheet";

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
    const missing = await missingCertificateNames(admin, orderId);
    if (missing && (missing.buyer || missing.seller)) {
      const role = user.id === missing.buyerId ? "buyer" : user.id === missing.sellerId ? "seller" : null;
      const mine = role ? missing[role] : false;
      const other = role === "buyer" ? "seller" : role === "seller" ? "buyer" : null;
      const { data: me } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      return (
        <main className="mx-auto max-w-xl px-4 py-16">
          <div className="rounded-2xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Certificate of Transfer</p>
            {mine ? (
              <>
                <h1 className="mt-2 text-xl font-semibold text-ink">Confirm your legal name</h1>
                <p className="mt-2 text-sm leading-6 text-ink-soft">
                  The certificate shows the full legal names of the buyer and the seller. Enter yours exactly as on your government ID.
                  {other && missing[other] ? ` The ${other} confirms theirs too, and the certificate is issued once both names are in.` : " The certificate is issued right after."}
                </p>
                <NameForm orderId={orderId} suggestion={(me?.full_name as string | null) ?? ""} />
              </>
            ) : (
              <>
                <h1 className="mt-2 text-xl font-semibold text-ink">Waiting for a legal name</h1>
                <p className="mt-2 text-sm leading-6 text-ink-soft">
                  {role
                    ? `Your name is in. The certificate is issued as soon as the ${other} confirms their legal name.`
                    : `Waiting for ${missing.buyer && missing.seller ? "the buyer and the seller" : missing.buyer ? "the buyer" : "the seller"} to confirm their legal name.`}
                </p>
              </>
            )}
            <Link href={`/dashboard/transfer/${orderId}`} className="mt-4 inline-block text-sm font-semibold text-brand-strong hover:underline">Back to the Transfer Room</Link>
          </div>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-ink-soft">
        The certificate is issued once the buyer has approved the handover. <Link href={`/dashboard/transfer/${orderId}`} className="font-semibold text-brand-strong">Back to the Transfer Room</Link>
      </main>
    );
  }
  const { lines } = buildCertificate(cert.input);
  // E-signature record for the two parties (display only, not part of the
  // fingerprinted text): the seller signs by handing over the assets, the
  // buyer by approving the handover.
  const { data: room } = await admin.from("asset_transfer_rooms").select("id").eq("order_id", orderId).maybeSingle();
  const { data: lastItem } = room
    ? await admin.from("asset_transfer_items").select("submitted_at").eq("room_id", room.id).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const host = (await headers()).get("host");
  const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";

  return (
    <main className="min-h-screen bg-paper-sunk py-8 print:bg-white print:py-0">
      <style>{"@page { size: A4 landscape; margin: 0; } @media print { html, body { background: #fff; } .cert-sheet { width: 297mm; height: 210mm; } }"}</style>
      <div className="mx-auto max-w-[1100px] px-4 print:max-w-none print:px-0">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href={`/dashboard/transfer/${orderId}`} className="text-sm font-semibold text-brand-strong hover:underline">Back to the Transfer Room</Link>
          <PrintButton />
        </div>
        <div className="shadow-[0_20px_60px_-20px_rgba(11,19,36,0.35)] print:shadow-none">
          <CertificateSheet
            input={cert.input}
            lines={lines}
            verifyCode={cert.verifyCode}
            textHash={cert.textHash}
            issuedAt={cert.issuedAt}
            version={CERT_VERSION}
            intact={cert.intact}
            origin={origin}
            signedBySeller={(lastItem?.submitted_at as string | undefined) ?? null}
            signedByBuyer={cert.input.completedAt}
          />
        </div>
        <p className="mt-3 text-center text-xs text-ink-faint print:hidden">Tip: in the print window choose Landscape and turn on Background graphics.</p>
      </div>
    </main>
  );
}
