"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Landmark, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { docFileError } from "@/lib/ownership-docs";
import { FUNDS_DOC_LABEL, FUNDS_VALID_DAYS, type FundsDocKind } from "@/lib/funds";
import { registerFundsProof, removeFundsProof, requestFundsUpload } from "@/lib/actions/funds";

export type BuyerFundsRow = { id: string; doc_kind: string; declared_amount_usd: number | null; status: string; verified_amount_usd: number | null; review_note: string | null; expires_at: string | null; created_at: string };

const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// Step 17 (26 Dec 2026): buyer's proof of funds.
export default function BuyerFundsView({ rows, current }: { rows: BuyerFundsRow[]; current: { amount: number; until: string } | null }) {
  const router = useRouter();
  const [kind, setKind] = useState<FundsDocKind>("bank_statement");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    const err = docFileError(file.name, file.size);
    if (err) return setMsg({ ok: false, text: err });
    if (!(Number(amount) > 0)) return setMsg({ ok: false, text: "Enter the amount the document shows, in US dollars." });
    setBusy(true);
    setMsg(null);
    try {
      const r = await requestFundsUpload(file.name, file.size);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      const supabase = createClient();
      if (!supabase) return setMsg({ ok: false, text: "Uploads aren't available right now." });
      const { error } = await supabase.storage.from("funds-proofs").uploadToSignedUrl(r.path, r.token, file, { contentType: file.type || undefined });
      if (error) return setMsg({ ok: false, text: "The upload failed. Please try again." });
      const done = await registerFundsProof(r.proofId, file.name, file.size, kind, Number(amount), note);
      if (!done.ok) return setMsg({ ok: false, text: done.error });
      setAmount("");
      setNote("");
      if (ref.current) ref.current.value = "";
      setMsg({ ok: true, text: "Uploaded. Durqo will review it and email you." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const card = "rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]";
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl">Proof of funds</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-soft">
          For bigger purchases, show sellers you can pay. Durqo checks your document privately; sellers who receive your offers then see
          &ldquo;Funds verified up to $X&rdquo;, never the document or your balance. It lasts {FUNDS_VALID_DAYS} days.
        </p>
      </div>

      <div className={card}>
        {current ? (
          <p className="flex items-center gap-2 text-sm text-ink">
            <ShieldCheck size={18} className="text-brand-strong" /> <b className="text-brand-strong">Funds verified up to {usd(current.amount)}</b> until {day(current.until)}.
          </p>
        ) : (
          <p className="text-sm text-ink-soft">Your funds aren&rsquo;t verified yet.</p>
        )}
      </div>

      <div className={card}>
        <h3 className="flex items-center gap-2 font-semibold text-ink">
          <Landmark size={17} /> Upload a document
        </h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-5 text-ink-soft">
          <li>A recent statement or bank letter (from the last 30 days) in your own name, showing the balance.</li>
          <li>You can cover your account number and transactions. Durqo only needs your name, the date, the bank and the balance.</li>
          <li>The file is private and is deleted from Durqo as soon as it has been reviewed. Only the result is kept.</li>
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as FundsDocKind)} className="rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink">
            {(Object.keys(FUNDS_DOC_LABEL) as FundsDocKind[]).map((k) => (
              <option key={k} value={k}>
                {FUNDS_DOC_LABEL[k]}
              </option>
            ))}
          </select>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="Amount shown (US$)"
            className="w-44 rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Note, e.g. the currency on the statement (optional)"
            className="min-w-[200px] flex-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          />
          <input ref={ref} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {busy ? "Uploading…" : "Choose file and upload"}
          </button>
        </div>
        <p className="mt-1 text-xs text-ink-soft">PDF or image, up to 15 MB.</p>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      </div>

      {rows.length > 0 && (
        <div className={card}>
          <h3 className="font-semibold text-ink">Your uploads</h3>
          <ul className="mt-3 divide-y divide-rule text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  {FUNDS_DOC_LABEL[r.doc_kind as FundsDocKind] ?? r.doc_kind} · uploaded {day(r.created_at)}
                  {r.status === "rejected" && r.review_note && <span className="block text-xs text-danger">{r.review_note}</span>}
                </span>
                <span className="flex items-center gap-2 text-xs">
                  {r.status === "verified" && r.verified_amount_usd ? (
                    <b className="text-brand-strong">
                      Verified: {usd(Number(r.verified_amount_usd))}
                      {r.expires_at ? ` until ${day(r.expires_at)}` : ""}
                    </b>
                  ) : r.status === "rejected" ? (
                    <b className="text-danger">Not confirmed</b>
                  ) : (
                    <span className="text-ink-soft">Waiting for review</span>
                  )}
                  {r.status === "pending" && (
                    <button
                      type="button"
                      onClick={async () => {
                        await removeFundsProof(r.id);
                        router.refresh();
                      }}
                      className="text-ink-soft hover:text-danger"
                    >
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
