"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DOC_TYPE_LABEL, docFileError, type OwnershipDocType } from "@/lib/ownership-docs";
import { registerOwnershipDoc, removeOwnershipDoc, requestOwnershipDocUpload } from "@/app/dashboard/seller/listings/ownership-doc-actions";

export type SellerOwnershipDoc = { id: string; name: string; doc_type: string; status: string; review_note: string | null; created_at: string };

const STATUS: Record<string, string> = { pending: "Waiting for review", accepted: "Accepted", rejected: "Not accepted" };

// 26 Dec 2026 (owner): ownership from documents in the seller's verified name.
export default function OwnershipDocsSection({ listingId, docs, bare = false, onChanged }: { listingId: string; docs: SellerOwnershipDoc[]; bare?: boolean; onChanged?: () => void }) {
  const nav = useRouter();
  // 28 Dec 2026: inside the Add New Business form the list is held by the form, which reloads it itself.
  const router = { refresh: () => (onChanged ? onChanged() : nav.refresh()) };
  const [type, setType] = useState<OwnershipDocType>("domain_registration");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    const err = docFileError(file.name, file.size);
    if (err) return setMsg({ ok: false, text: err });
    setBusy(true);
    setMsg(null);
    try {
      const r = await requestOwnershipDocUpload(listingId, file.name, file.size);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      const supabase = createClient();
      if (!supabase) return setMsg({ ok: false, text: "Uploads aren't available right now." });
      const { error } = await supabase.storage.from("ownership-docs").uploadToSignedUrl(r.path, r.token, file, { contentType: file.type || undefined });
      if (error) return setMsg({ ok: false, text: "The upload failed. Please try again." });
      const done = await registerOwnershipDoc(listingId, r.docId, file.name, file.size, type, note);
      if (!done.ok) return setMsg({ ok: false, text: done.error });
      setNote("");
      if (ref.current) ref.current.value = "";
      setMsg({ ok: true, text: "Uploaded. Durqo will check it and let you know." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={bare ? "" : "mt-4 rounded-xl border border-rule bg-paper p-4"}>
      {!bare && (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <FileCheck2 size={15} /> Ownership documents
          </p>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            Upload a document in your own name that shows you own this business: domain registration or registrar invoice, hosting
            invoice, trade licence or company registration, or your app-store developer account. The name must match your verified ID.
            Files are private: only Durqo&rsquo;s team can open them, never buyers.
          </p>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={type} onChange={(e) => setType(e.target.value as OwnershipDocType)} className="rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm text-ink">
          {(Object.keys(DOC_TYPE_LABEL) as OwnershipDocType[]).map((k) => (
            <option key={k} value={k}>{DOC_TYPE_LABEL[k]}</option>
          ))}
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder="Note for Durqo (optional)"
          className="min-w-[200px] flex-1 rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        />
        <input ref={ref} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="rounded-lg border border-rule bg-paper-raised px-4 py-2 text-sm font-semibold text-ink hover:border-brand disabled:opacity-60">
          {busy ? "Uploading…" : "Upload a document or screenshot"}
        </button>
      </div>
      <p className="mt-1 text-xs text-ink-soft">PDF or image, up to 15 MB.</p>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      {docs.length > 0 && (
        <ul className="mt-3 divide-y divide-rule rounded-lg border border-rule bg-paper-raised text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="text-ink">{DOC_TYPE_LABEL[d.doc_type as OwnershipDocType] ?? d.doc_type}</span>
                <span className="text-ink-soft"> · {d.name}</span>
                {d.status === "rejected" && d.review_note && <span className="block text-xs text-danger">{d.review_note}</span>}
              </span>
              <span className="flex items-center gap-2 text-xs">
                <span className={d.status === "accepted" ? "font-semibold text-brand-strong" : d.status === "rejected" ? "font-semibold text-danger" : "text-ink-soft"}>
                  {STATUS[d.status] ?? d.status}
                </span>
                {d.status === "pending" && (
                  <button type="button" onClick={async () => { await removeOwnershipDoc(listingId, d.id); router.refresh(); }} className="text-ink-soft hover:text-danger">
                    Remove
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
