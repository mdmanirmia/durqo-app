import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/require-session";
import { roomContext } from "@/lib/deal-room.server";
import { loadAgreement } from "@/lib/agreement.server";
import { AGREEMENT_VERSION, buildAgreement } from "@/lib/agreement";
import PrintButton from "@/components/deals/PrintButton";

// Step 15 (Dec 26, 2026): the purchase agreement with its signature certificate,
// for the buyer, the seller and Durqo admins. Print or save as PDF from the browser.
export const dynamic = "force-dynamic";
export const metadata = { title: "Purchase agreement | Durqo", robots: { index: false, follow: false } };

const utc = (d: string) => new Date(d).toISOString().replace("T", " ").slice(0, 19) + " UTC";
const maskIp = (ip: string | null) => (ip ? ip.replace(/(\d+)\.(\d+)$/, "x.x").replace(/:[0-9a-f]+:[0-9a-f]+$/i, ":x:x") : "not recorded");

export default async function AgreementPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireSession();
  const { roomId } = await params;
  const ctx = await roomContext(roomId);
  if (!ctx) notFound();
  const a = await loadAgreement(ctx.admin, roomId);
  if (!a) notFound();
  const { title, sections } = buildAgreement(a.input);
  const signed = (r: "buyer" | "seller") => a.signatures.find((s) => s.role === r);

  return (
    <main className="min-h-screen bg-paper py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-3xl px-4">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href={`/dashboard/deals/${roomId}`} className="text-sm font-semibold text-brand-strong hover:underline">Back to the deal room</Link>
          <PrintButton />
        </div>
        <article className="rounded-2xl border border-rule bg-paper-raised p-8 text-[14px] leading-6 text-ink print:border-0 print:p-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Durqo · durqo.com</p>
          <h1 className="mt-1 text-2xl font-semibold">{title}</h1>
          <p className="text-xs text-ink-soft">
            Version {a.version} · Reference {a.input.reference} · Date {a.input.date} · Verification code {a.verifyCode}
          </p>
          {!a.intact && <p className="mt-3 font-semibold text-danger">Warning: this agreement&rsquo;s text does not match its record.</p>}
          {sections.map((s) => (
            <section key={s.title} className="mt-5 break-inside-avoid">
              <h2 className="font-semibold">{s.title}</h2>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          ))}

          <section className="mt-8 grid gap-4 sm:grid-cols-2 break-inside-avoid">
            {(["seller", "buyer"] as const).map((r) => {
              const s = signed(r);
              return (
                <div key={r} className="rounded-xl border border-rule p-4">
                  <p className="text-xs font-semibold uppercase text-ink-soft">{r}</p>
                  <p className="mt-2 min-h-[28px] font-serif text-xl italic">{s ? s.typedName : ""}</p>
                  <p className="border-t border-rule pt-1 text-xs text-ink-soft">{r === "seller" ? a.input.sellerName : a.input.buyerName}</p>
                  <p className="text-xs text-ink-soft">{s ? `Signed electronically ${utc(s.signedAt)}` : "Not signed yet"}</p>
                </div>
              );
            })}
          </section>

          <section className="mt-8 break-inside-avoid rounded-xl border border-rule bg-paper p-4 text-xs leading-5">
            <h2 className="text-sm font-semibold">Signature certificate</h2>
            <p className="mt-1">Issued by Durqo Marketplace Inc. for agreement {a.verifyCode} (template {AGREEMENT_VERSION}).</p>
            <p className="mt-1 break-all">Document fingerprint (SHA-256 of the agreement text): {a.textHash}</p>
            <p>Prepared: {utc(a.createdAt)}</p>
            <ul className="mt-2 space-y-1">
              {a.signatures.map((s) => (
                <li key={s.role}>
                  {s.role === "seller" ? "Seller" : "Buyer"}: typed &ldquo;{s.typedName}&rdquo;; legal name verified by Durqo from government ID; signed {utc(s.signedAt)} from IP {maskIp(s.ip)}.
                </li>
              ))}
              {!a.signatures.length && <li>No signatures yet.</li>}
            </ul>
            <p className="mt-2">
              Anyone can check this agreement at durqo.com/verify/{a.verifyCode}. If the fingerprint shown there matches the one above, the text has not been changed since it was signed.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
