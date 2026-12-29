"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, FilePen, FileText, Lock, MessageSquare, ShieldCheck, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MAX_FILE_BYTES, NDA_IS_DRAFT, NDA_SECTIONS, NDA_VERSION, fileError } from "@/lib/deal-room";
import {
  prepareAgreement,
  signAgreement,
  acceptRoomNda,
  answerRoomQuestion,
  askRoomQuestion,
  openRoomFile,
  registerRoomFile,
  removeRoomFile,
  requestRoomUpload,
} from "@/lib/actions/deal-room";
import type { RoomView } from "@/lib/deal-room.server";

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const when = (d: string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const ACTION: Record<string, string> = {
  nda_accepted: "accepted the confidentiality terms",
  agreement_created: "prepared the purchase agreement",
  agreement_signed: "signed the purchase agreement",
  file_uploaded: "added",
  file_opened: "opened",
  file_removed: "removed",
  question_asked: "asked a question",
  question_answered: "answered a question",
};

const card = "rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]";

export default function DealRoomView({ room }: { room: RoomView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [legalName, setLegalName] = useState("");
  const [agree, setAgree] = useState(false);
  const [note, setNote] = useState("");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [sigName, setSigName] = useState("");
  const [sigConsent, setSigConsent] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const meIn = room.side !== "admin" && room.ndas.some((n) => n.side === room.side);
  const other = room.side === "buyer" ? "seller" : "buyer";
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      else router.refresh();
    });

  async function upload(file: File) {
    const err = fileError(file.name, file.size);
    if (err) return setError(err);
    setError(null);
    setUploading(true);
    try {
      const r = await requestRoomUpload(room.id, file.name, file.size);
      if (!r.ok) return setError(r.error);
      const supabase = createClient();
      if (!supabase) return setError("Uploads aren't available right now.");
      const { error: upErr } = await supabase.storage.from("deal-room").uploadToSignedUrl(r.path, r.token, file, { contentType: file.type || undefined });
      if (upErr) return setError("The upload failed. Please try again.");
      const done = await registerRoomFile(room.id, r.fileId, file.name, file.size, file.type, note);
      if (!done.ok) return setError(done.error);
      setNote("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-strong">
          <Lock size={14} /> Private deal room
        </p>
        <h2 className="mt-1 text-xl">{room.listingTitle}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Agreed price {usd(room.amount)}. Only the buyer, the seller and Durqo can see this room. Files open through Durqo and every
          open is recorded.
        </p>
        {room.listingSlug && (
          <Link href={`/listing/${room.listingSlug}`} className="mt-1 inline-block text-sm font-semibold text-brand-strong hover:underline">
            View the listing
          </Link>
        )}
      </div>

      {error && <p className="rounded-lg bg-danger-soft px-4 py-2 text-sm text-danger">{error}</p>}

      {room.access === "offer_not_active" && (
        <div className={card}>
          <p className="text-sm text-ink">This offer is no longer active, so the room is closed.</p>
        </div>
      )}

      {room.access === "needs_id" && (
        <div className={card}>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><ShieldCheck size={17} /> Step 1: both sides verify their ID</h3>
          <p className="mt-1 text-sm text-ink-soft">
            Durqo checks both people&rsquo;s ID before a deal starts, so the confidentiality terms carry real, legal names.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            <li>Buyer: {room.buyerIdVerified ? <b className="text-brand-strong">verified</b> : <b className="text-ink">not yet</b>}</li>
            <li>Seller: {room.sellerIdVerified ? <b className="text-brand-strong">verified</b> : <b className="text-ink">not yet</b>}</li>
          </ul>
          {room.side !== "admin" && !(room.side === "buyer" ? room.buyerIdVerified : room.sellerIdVerified) && (
            <Link href="/dashboard/seller/verification" className="mt-3 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
              Verify your ID
            </Link>
          )}
        </div>
      )}

      {(room.access === "needs_nda" || room.access === "open") && (
        <div className={card}>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><FileText size={17} /> Confidentiality terms</h3>
          {NDA_IS_DRAFT && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              Draft wording, awaiting legal review. Not yet in use on durqo.com.
            </p>
          )}
          <p className="mt-3 text-sm text-ink-soft">Mutual confidentiality agreement for this deal (version {NDA_VERSION}). Both the buyer and the seller accept it.</p>
          <div className="mt-2 max-h-[420px] space-y-3 overflow-y-auto rounded-xl border border-rule bg-paper p-4">
            {NDA_SECTIONS.map((sec) => (
              <div key={sec.title}>
                <p className="text-sm font-semibold text-ink">{sec.title}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-5 text-ink">
                  {sec.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-sm text-ink-soft">
            {(["buyer", "seller"] as const).map((s) => {
              const n = room.ndas.find((x) => x.side === s);
              return (
                <li key={s}>
                  {s === "buyer" ? "Buyer" : "Seller"}:{" "}
                  {n ? <span className="text-ink">accepted as <b>{n.legalName}</b> on {when(n.acceptedAt)}</span> : "not yet"}
                </li>
              );
            })}
          </ul>
          {room.side !== "admin" && !meIn && (
            <div className="mt-4 space-y-2">
              {!room.myLegalName && (
                <input
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Your full legal name, exactly as on your ID"
                  className="w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              )}
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
                <span>
                  I, <b>{room.myLegalName ?? (legalName || "…")}</b>, agree to these terms for this deal.
                </span>
              </label>
              <button
                type="button"
                disabled={pending || !agree || (!room.myLegalName && legalName.trim().length < 2)}
                onClick={() => run(() => acceptRoomNda(room.id, legalName))}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                Accept and continue
              </button>
            </div>
          )}
          {room.access === "needs_nda" && meIn && <p className="mt-3 text-sm text-ink-soft">Waiting for the {other} to accept. We&rsquo;ll email you.</p>}
        </div>
      )}

      {(room.access === "open" || (room.side === "admin" && room.agreement)) && (
        <div className={card}>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><FilePen size={17} /> Purchase agreement</h3>
          {!room.agreement ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Durqo fills in the agreement from this deal: both legal names, the business and its assets, the agreed price, the fee and the
                handover. Both of you sign it here before the buyer pays.
              </p>
              {room.side !== "admin" && (
                <button type="button" disabled={pending} onClick={() => run(() => prepareAgreement(room.id))} className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                  Prepare the agreement
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Code <b className="text-ink">{room.agreement.verifyCode}</b> · prepared {when(room.agreement.createdAt)}.{" "}
                <Link href={`/dashboard/deals/${room.id}/agreement`} className="font-semibold text-brand-strong hover:underline">Read, print or save as PDF</Link>
              </p>
              {!room.agreement.intact && <p className="mt-2 text-sm font-semibold text-danger">This agreement&rsquo;s text doesn&rsquo;t match its record. Don&rsquo;t sign; contact Durqo.</p>}
              <ul className="mt-2 space-y-1 text-sm">
                {(["seller", "buyer"] as const).map((r) => {
                  const sig = room.agreement!.signed.find((x) => x.role === r);
                  return (
                    <li key={r}>
                      {r === "seller" ? "Seller" : "Buyer"} ({r === "seller" ? room.agreement!.sellerName : room.agreement!.buyerName}):{" "}
                      {sig ? <b className="text-brand-strong">signed {when(sig.at)}</b> : <span className="text-ink-soft">not signed yet</span>}
                    </li>
                  );
                })}
              </ul>
              {room.side !== "admin" && room.agreement.intact && !room.agreement.signed.some((x) => x.role === room.side) && (
                <div className="mt-3 space-y-2 rounded-xl border border-rule bg-paper p-3">
                  <p className="text-sm text-ink">Read the whole agreement first. To sign, type your full legal name exactly as it appears in it:</p>
                  <input
                    value={sigName}
                    onChange={(e) => setSigName(e.target.value)}
                    placeholder={room.side === "buyer" ? room.agreement.buyerName : room.agreement.sellerName}
                    className="w-full rounded-lg border border-rule bg-paper-raised px-3 py-2 font-serif text-base italic text-ink focus:border-brand focus:outline-none"
                  />
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" checked={sigConsent} onChange={(e) => setSigConsent(e.target.checked)} className="mt-1" />
                    <span>I have read the purchase agreement, I agree to it, and I sign it electronically. My signature counts the same as a handwritten one.</span>
                  </label>
                  <button type="button" disabled={pending || !sigConsent || sigName.trim().length < 2} onClick={() => run(() => signAgreement(room.id, sigName, sigConsent))} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                    Sign the agreement
                  </button>
                </div>
              )}
              {room.agreement.signed.length >= 2 && (
                <p className="mt-2 text-sm text-brand-strong">Signed by both sides.{room.side === "buyer" ? " You can now pay at the agreed price from your Offers page." : ""}</p>
              )}
            </>
          )}
        </div>
      )}

      {(room.access === "open" || (room.side === "admin" && room.files.length > 0)) && (
        <div className={card}>
          <h3 className="font-semibold text-ink">Documents</h3>
          {room.files.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No documents yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-rule rounded-xl border border-rule">
              {room.files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{f.name}</p>
                    <p className="text-xs text-ink-soft">
                      {size(f.sizeBytes)} · added by the {f.bySide} {when(f.createdAt)}
                      {f.note ? ` · ${f.note}` : ""}
                    </p>
                  </div>
                  {room.side !== "admin" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            setError(null);
                            const r = await openRoomFile(room.id, f.id);
                            if (!r.ok) setError(r.error);
                            else window.open(r.url, "_blank", "noopener");
                          })
                        }
                        className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand"
                      >
                        Open
                      </button>
                      {f.byMe && (
                        <button type="button" disabled={pending} onClick={() => run(() => removeRoomFile(room.id, f.id))} className="rounded-lg px-2 py-1.5 text-xs text-ink-soft hover:text-danger">
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {room.side !== "admin" && room.access === "open" && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Short note about the file (optional)"
                className="min-w-[220px] flex-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <input ref={fileRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                <Upload size={15} /> {uploading ? "Uploading…" : "Add a document"}
              </button>
              <span className="w-full text-xs text-ink-soft">PDF, images, spreadsheets, Word, text or ZIP, up to {MAX_FILE_BYTES / 1024 / 1024} MB.</span>
            </div>
          )}
        </div>
      )}

      {(room.access === "open" || (room.side === "admin" && room.questions.length > 0)) && (
        <div className={card}>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><MessageSquare size={17} /> Questions and answers</h3>
          {room.questions.length === 0 && <p className="mt-2 text-sm text-ink-soft">No questions yet.</p>}
          <ul className="mt-3 space-y-3">
            {room.questions.map((q) => (
              <li key={q.id} className="rounded-xl border border-rule bg-paper p-3 text-sm">
                <p className="text-ink"><b>Q:</b> {q.question}</p>
                <p className="text-xs text-ink-soft">{q.byMe ? "You" : `The ${other}`} · {when(q.askedAt)}</p>
                {q.answer ? (
                  <p className="mt-2 text-ink"><b>A:</b> {q.answer}</p>
                ) : room.side !== "admin" && !q.byMe ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={answers[q.id] ?? ""}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                      placeholder="Your answer"
                      className="flex-1 rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                    />
                    <button type="button" disabled={pending || !(answers[q.id] ?? "").trim()} onClick={() => run(() => answerRoomQuestion(room.id, q.id, answers[q.id] ?? ""))} className="rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-paper disabled:opacity-50">
                      Answer
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-ink-soft">Waiting for an answer.</p>
                )}
              </li>
            ))}
          </ul>
          {room.side !== "admin" && room.access === "open" && (
            <div className="mt-3 flex gap-2">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={2000}
                placeholder={`Ask the ${other} a question`}
                className="flex-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <button
                type="button"
                disabled={pending || question.trim().length < 3}
                onClick={() =>
                  run(async () => {
                    const r = await askRoomQuestion(room.id, question);
                    if (r.ok) setQuestion("");
                    return r;
                  })
                }
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                Ask
              </button>
            </div>
          )}
        </div>
      )}

      <div className={card}>
        <h3 className="flex items-center gap-2 font-semibold text-ink"><Eye size={17} /> Activity record</h3>
        <p className="mt-1 text-xs text-ink-soft">Who did what in this room, and when. Both sides and Durqo can see it.</p>
        {room.log.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Nothing yet.</p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {room.log.map((l, i) => (
              <li key={i} className="text-ink-soft">
                <span className="text-ink">{when(l.at)}</span> · {l.who === room.side ? "You" : `The ${l.who}`} {ACTION[l.action] ?? l.action}
                {l.fileName ? ` "${l.fileName}"` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
