import type { Metadata } from "next";
import { BadgeCheck, CircleAlert } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { initials } from "@/lib/agreement";
import { sha256 } from "@/lib/agreement.server";

// Step 15 (Dec 26, 2026): public check of a Durqo purchase agreement or
// transfer certificate by its code. Shows no price, business or full names
// (deal terms stay confidential): only initials, dates and the fingerprint.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify a Durqo document", robots: { index: false, follow: false } };

const utc = (d: string) => new Date(d).toISOString().replace("T", " ").slice(0, 16) + " UTC";

export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const admin = createAdminClient();
  const clean = code.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 12);
  const { data: a } = admin && clean.length === 12
    ? await admin.from("deal_agreements").select("id, version, text, text_hash, created_at, body").eq("verify_code", clean).maybeSingle()
    : { data: null };
  const { data: sigs } = a && admin ? await admin.from("deal_agreement_signatures").select("role, signed_at").eq("agreement_id", a.id) : { data: [] };
  const body = (a?.body ?? {}) as { buyerName?: string; sellerName?: string };
  const intact = a ? sha256(a.text as string) === a.text_hash : false;

  return (
    <main className="dash-bg min-h-screen">
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-2xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Durqo document check</p>
          {!a ? (
            <>
              <h1 className="mt-2 flex items-center gap-2 text-xl font-semibold text-ink"><CircleAlert className="text-danger" /> No document with code {clean || code}</h1>
              <p className="mt-2 text-sm text-ink-soft">Check the code on the document and try again.</p>
            </>
          ) : (
            <>
              <h1 className="mt-2 flex items-center gap-2 text-xl font-semibold text-ink">
                <BadgeCheck className={intact ? "text-brand-strong" : "text-danger"} /> Purchase agreement {clean}
              </h1>
              <ul className="mt-3 space-y-1 text-sm text-ink">
                <li>Issued by Durqo Marketplace Inc., template {a.version as string}, prepared {utc(a.created_at as string)}.</li>
                {(sigs ?? []).map((s) => (
                  <li key={s.role as string}>
                    Signed by the {s.role as string} ({initials((s.role === "buyer" ? body.buyerName : body.sellerName) ?? "")}) on {utc(s.signed_at as string)}, with a legal name verified from ID.
                  </li>
                ))}
                {(sigs ?? []).length < 2 && <li className="text-ink-soft">Not yet signed by both sides.</li>}
                <li className={intact ? "text-brand-strong" : "font-semibold text-danger"}>
                  {intact ? "The text is unchanged since it was prepared." : "Warning: the stored text does not match its fingerprint."}
                </li>
              </ul>
              <p className="mt-3 break-all rounded-lg bg-paper px-3 py-2 text-xs text-ink-soft">Fingerprint (SHA-256): {a.text_hash as string}</p>
              <p className="mt-2 text-xs text-ink-soft">Compare this fingerprint with the one printed on your copy. The price and business details stay private to the two sides.</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
