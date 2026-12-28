"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BadgeCheck, Plug, Video } from "lucide-react";
import { submitVerificationVideo } from "@/app/dashboard/seller/listings/verification-video-actions";
import { CHECK_LABELS, VIDEO_INSTRUCTIONS, type CheckType } from "@/lib/verification";
import LiveCallRequest from "@/components/dashboard/LiveCallRequest";
import OwnershipDocsSection, { type SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import IncomeConnectSection, { type SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";
import OwnershipGuideBox from "@/components/dashboard/OwnershipGuideBox";

// 26 Dec 2026: seller's "Get verified" card on the listing edit page.
// 1) Connect Google Analytics (read automatically), or
// 2) a Loom screen recording for what cannot be connected (admin reviews it).

export type SellerProofRequest = { id: string; checks: string[]; options: string[]; note: string | null; created_at: string };
export type SellerVideoRow = { id: string; video_url: string; checks: string[]; status: string; review_note: string | null; created_at: string };

const TYPES: CheckType[] = ["ownership", "revenue", "traffic"];
const STATUS: Record<string, string> = { pending: "Waiting for review", accepted: "Accepted", rejected: "Not accepted" };

const ASK: Record<string, string> = { access: "give Durqo access to the account (steps below)", connect: "connect the business's account", video: "send a Loom screen recording", live_call: "join a short live video call with Durqo" };

// 26 Dec 2026 (owner): only what exists is asked for. `applies` comes from
// checksThatApply(): ownership always; revenue only when the business earns;
// traffic only when it has traffic data.
export default function GetVerifiedCard({ listingId, gaStatus, videos, requests = [], incomeConns = [], applies = TYPES, ownershipDocs = [], category = null, categoryName = null }: { category?: string | null; categoryName?: string | null; listingId: string; gaStatus: string | null; videos: SellerVideoRow[]; requests?: SellerProofRequest[]; incomeConns?: SellerIncomeConn[]; applies?: CheckType[]; ownershipDocs?: SellerOwnershipDoc[] }) {
  const needsRevenue = applies.includes("revenue");
  const needsTraffic = applies.includes("traffic");
  const [url, setUrl] = useState("");
  const [checks, setChecks] = useState<CheckType[]>([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = "w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none";

  return (
    <section id="get-verified" className="mb-6 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <BadgeCheck size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-ink">Get your listing verified</h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Verified listings show buyers what Durqo checked: {needsRevenue || needsTraffic ? `ownership${needsRevenue ? ", revenue" : ""}${needsTraffic ? " and traffic" : ""}` : "ownership"}. Connect an account where you can, and send a short screen recording for the rest.
            {!needsRevenue && " Your listing reports no revenue, so there is no revenue to check."}
            {!needsTraffic && " It shows no traffic, so there is no traffic to check."}
          </p>
        </div>
      </div>

      {requests.length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink">
          <p className="font-semibold">Durqo asked for stronger proof</p>
          {requests.map((r) => (
            <p key={r.id} className="mt-1 text-[13px] leading-5">
              For {r.checks.map((c) => CHECK_LABELS[c as CheckType] ?? c).join(", ")}: please {r.options.map((o) => ASK[o] ?? o).join(", or ")}.
              {r.note ? <span className="block italic text-ink-soft">&ldquo;{r.note}&rdquo;</span> : null}
            </p>
          ))}
          <p className="mt-1 text-xs text-ink-soft">Your listing stays live in the meantime. For a live call, reply to Durqo&rsquo;s email to choose a time.</p>
        </div>
      )}

      <OwnershipGuideBox category={category} categoryName={categoryName} />

      {(needsRevenue || incomeConns.length > 0) && <IncomeConnectSection listingId={listingId} conns={incomeConns} />}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-rule bg-paper p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Plug size={15} /> 1. Connect Google Analytics
          </p>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            {needsTraffic ? "Fastest: traffic is verified automatically, and Durqo confirms ownership." : "Optional: helps Durqo confirm ownership of a website."} Status:{" "}
            <b className={gaStatus === "active" ? "text-brand-strong" : "text-ink"}>{gaStatus === "active" ? "connected" : gaStatus ? "needs reconnecting" : "not connected"}</b>
          </p>
          <Link href={`/dashboard/seller/listings/ga-connect?listingId=${listingId}`} className="mt-3 inline-block rounded-lg border border-rule-strong px-3 py-1.5 text-sm font-semibold text-ink hover:bg-paper-sunk">
            {gaStatus === "active" ? "Manage connection" : "Connect Google Analytics"}
          </Link>
        </div>

        <div className="rounded-xl border border-rule bg-paper p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BadgeCheck size={15} /> 2. Give Durqo view access
          </p>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            Add <b>support@durqo.com</b> as a viewer in Google Analytics, Google Search Console, AdSense or your store, then email
            support@durqo.com. Durqo checks it there and marks it verified.
          </p>
        </div>

        <div className="md:col-span-2 -mt-4">
          <OwnershipDocsSection listingId={listingId} docs={ownershipDocs} />
        </div>

        <div className="rounded-xl border border-rule bg-paper p-4 md:col-span-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Video size={15} /> 3. Send a screen recording (Loom)
          </p>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            For what can&rsquo;t be connected, like income paid to a bank or bKash. Record your screen with{" "}
            <a href="https://www.loom.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-hover underline">Loom</a> (free),
            start by saying &ldquo;Durqo&rdquo; and today&rsquo;s date, and keep the address bar visible.
          </p>
        </div>
      </div>

      <p className="mt-3 text-[13px] leading-5 text-ink-soft">
        The income and traffic screenshots you uploaded with your listing are checked by Durqo too. If they can&rsquo;t be
        confirmed, Durqo will ask for one of the options above.
      </p>

      <div className="mt-4 rounded-xl border border-rule bg-paper p-4">
        <p className="text-sm font-semibold text-ink">What does your video show?</p>
        <div className="mt-2 space-y-2">
          {applies.map((t) => (
            <label key={t} className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-brand-strong"
                checked={checks.includes(t)}
                onChange={(e) => setChecks((c) => (e.target.checked ? [...c, t] : c.filter((x) => x !== t)))}
              />
              <span>
                <b className="text-ink">{CHECK_LABELS[t]}</b>
                <span className="block text-[13px] leading-5 text-ink-soft">{VIDEO_INSTRUCTIONS[t]}</span>
              </span>
            </label>
          ))}
        </div>
        <label className="mt-3 block text-xs font-semibold text-ink-soft">
          Loom share link
          <input className={`${field} mt-1`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.loom.com/share/..." />
        </label>
        <label className="mt-3 block text-xs font-semibold text-ink-soft">
          Note for Durqo (optional, e.g. which months you showed)
          <textarea className={`${field} mt-1`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await submitVerificationVideo({ listingId, url, checks, note });
              if (r.ok) {
                setMsg({ ok: true, text: "Sent. Durqo will review it and let you know." });
                setUrl("");
                setChecks([]);
                setNote("");
              } else setMsg({ ok: false, text: r.error ?? "Couldn't send." });
            })
          }
          className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          Send for review
        </button>
      </div>

      <LiveCallRequest listingId={listingId} applies={applies} />

      {videos.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-semibold text-ink">Your recordings</p>
          <ul className="mt-2 divide-y divide-rule rounded-xl border border-rule bg-paper text-sm">
            {videos.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span className="text-ink">
                  {v.checks.map((c) => CHECK_LABELS[c as CheckType] ?? c).join(", ")}{" "}
                  <a href={v.video_url} target="_blank" rel="noopener noreferrer" className="text-brand-hover underline">video</a>
                </span>
                <span className={`text-xs font-semibold ${v.status === "accepted" ? "text-brand-strong" : v.status === "rejected" ? "text-danger" : "text-ink-soft"}`}>
                  {STATUS[v.status] ?? v.status}
                  {v.status === "rejected" && v.review_note ? `: ${v.review_note}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
