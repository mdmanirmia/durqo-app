"use client";

import { useState, useTransition } from "react";
import { Phone } from "lucide-react";
import { requestLiveCall } from "@/app/dashboard/seller/listings/verification-video-actions";
import { CHECK_LABELS, type CheckType } from "@/lib/verification";

const CHECKS: CheckType[] = ["ownership", "revenue", "traffic"];

// 26 Dec 2026: "4. Ask for a live video call", for sellers who can't connect
// an account or record a video.
export default function LiveCallRequest({ listingId, applies = CHECKS, fixed, bare = false }: { listingId: string; applies?: CheckType[]; fixed?: CheckType; bare?: boolean }) {
  const [picked, setChecks] = useState<CheckType[]>([]);
  const checks = fixed ? [fixed] : picked;
  const [when, setWhen] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className={bare ? "" : "mt-4 rounded-xl border border-rule bg-paper p-4"}>
      {!bare && (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Phone size={15} /> Ask for a live video call
          </p>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            If you can&rsquo;t connect an account or record a video, show it to Durqo on a short call (about 15 minutes). Durqo will email you to choose a time.
          </p>
        </>
      )}
      {!fixed && <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {applies.map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={checks.includes(c)}
              onChange={(e) => setChecks((v) => (e.target.checked ? [...v, c] : v.filter((x) => x !== c)))}
            />
            {CHECK_LABELS[c]}
          </label>
        ))}
      </div>}
      <input
        value={when}
        onChange={(e) => setWhen(e.target.value)}
        maxLength={300}
        placeholder="Days and times that suit you, and your time zone (optional)"
        className="mt-2 w-full rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
      />
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await requestLiveCall({ listingId, checks, when });
            setMsg(r.ok ? { ok: true, text: "Sent. Durqo will email you to choose a time." } : { ok: false, text: r.error ?? "Couldn't send." });
          })
        }
        className="mt-3 rounded-lg border border-rule bg-paper-raised px-4 py-2 text-sm font-semibold text-ink hover:border-brand disabled:opacity-60"
      >
        Ask for a call
      </button>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
    </div>
  );
}
