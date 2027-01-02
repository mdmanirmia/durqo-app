"use client";

import { useState, useTransition } from "react";
import { BadgeCheck, ChevronDown, FileSearch, History, ShieldCheck } from "lucide-react";
import {
  CHECK_LABELS,
  isStaleCheck,
  ACTIVE_CHECKS,
  METHODS_AVAILABLE_NOW,
  PROOF_KINDS,
  REVENUE_STATUS_LABELS,
  dateLabel,
  methodLabel,
  missingForBadge,
  checksThatApply,
  periodLabel,
  type CheckType,
  type ListingVerification,
  type RevenueStatus,
} from "@/lib/verification";
import { unwrapAction } from "@/lib/action-result";
import { ownershipGuide, orderOwnershipMethods } from "@/lib/ownership-guide";
import { endListingCheck, openOwnershipDoc, recordListingCheck, rejectOwnershipDoc, rejectVerificationVideo, requestStrongerProof, setRevenueStatus } from "@/app/dashboard/admin/verification-actions";
import { lastTwelveIncomeMonths } from "@/lib/income-months";
import SellerEvidencePanel, { type SellerEvidence } from "@/components/admin/SellerEvidencePanel";
import { DOC_TYPE_LABEL, type OwnershipDocType } from "@/lib/ownership-docs";

// Admin "Verification" card on the listing edit page (Dec 26, 2026).
// Records each check as a dated history row; never edits an old one.

export type AdminCheckRow = {
  id: string;
  check_type: CheckType;
  status: string;
  source_kind: string;
  method: string;
  period_start: string | null;
  period_end: string | null;
  public_summary: string | null;
  internal_notes: string | null;
  verified_at: string;
  expires_at: string | null;
  ended_reason: string | null;
  verifier_name: string | null;
};
// The listing's Google Analytics connection (seller signed in with Google), shown on the ownership check.
export type AdminGaConnection = { status: string; propertyName: string | null; accountName: string | null; website: string | null } | null;
// 28 Dec 2026: the seller's connected YouTube channel (listing_youtube_connections).
export type AdminYtConnection = { status: string; channel: string | null; handle: string | null; matches: boolean | null; website: string | null; views: number | null; revenue: boolean } | null;
export type AdminProofRequest = { id: string; checks: string[]; options: string[]; note: string | null; created_at: string; resolved_at: string | null };
export type AdminProofImage = { id: string; url: string; kind: string };
export type AdminVideoRow = { id: string; video_url: string; checks: string[]; note: string | null; status: string; review_note: string | null; created_at: string };
// 26 Dec 2026 (owner): ownership documents uploaded privately by the seller.
export type AdminOwnershipDoc = { id: string; name: string; doc_type: string; note: string | null; status: string; review_note: string | null; created_at: string };
export type AdminSellerId = { idVerified: boolean; legalName: string | null };
export type AdminEventRow = { id: number; check_type: string | null; event: string; reason: string | null; created_at: string };

const TYPES: CheckType[] = ACTIVE_CHECKS;
const input = "w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none";

// 28 Dec 2026 (owner: "first month and last month keno abar ... ei dhoroner
// issue full solve koro"): the months a check covers are filled in by the
// server (revenue: the months the seller reported income in the last 12
// full months; traffic: the last 12 full months). An admin only opens this
// to change them.
function PeriodChooser({ type, from, to, setFrom, setTo }: { type: CheckType; from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const months = lastTwelveIncomeMonths();
  const label = (k: string) => {
    const m = months.find((x) => x.key.slice(0, 7) === k);
    return m?.label ?? k;
  };
  return (
    <div className="rounded-lg border border-rule bg-paper-raised px-3 py-2 text-xs text-ink">
      <span className="font-semibold">Months covered: </span>
      {from && to
        ? `${label(from)} – ${label(to)}`
        : type === "revenue"
          ? "set automatically: the months the seller reported income (last 12 full months)"
          : `set automatically: ${months[months.length - 1]?.label} – ${months[0]?.label}`}{" "}
      <button type="button" onClick={() => setOpen((o) => !o)} className="font-semibold text-brand-hover underline">
        {open ? "Use automatic" : "Change"}
      </button>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="block font-semibold text-ink-soft">
            First month
            <input type="month" className={`${input} mt-1`} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="block font-semibold text-ink-soft">
            Last month
            <input type="month" className={`${input} mt-1`} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      )}
    </div>
  );
}

function RecordForm({ listingId, type, onDone, ga, yt = null, videos, proofs, docs = [], sellerId = { idVerified: false, legalName: null }, category = null }: { category?: string | null; listingId: string; type: CheckType; onDone: () => void; ga: AdminGaConnection; yt?: AdminYtConnection; videos: AdminVideoRow[]; proofs: AdminProofImage[]; docs?: AdminOwnershipDoc[]; sellerId?: AdminSellerId }) {
  const usableDocs = docs.filter((d) => d.status === "pending" || d.status === "accepted");
  const [docIds, setDocIds] = useState<string[]>(usableDocs.filter((d) => d.status === "pending").map((d) => d.id));
  const [nameMatches, setNameMatches] = useState(false);
  const [docForBusiness, setDocForBusiness] = useState(false);
  const [rejectFor, setRejectFor] = useState<Record<string, string>>({});
  const myProofs = proofs.filter((p) => (PROOF_KINDS[type] ?? []).includes(p.kind));
  const [proofMatches, setProofMatches] = useState(false);
  // 28 Dec 2026: prefilled with the account this kind of check usually uses; the admin can change it.
  const [accessAccount, setAccessAccount] = useState(
    category === "youtube-channels"
      ? "YouTube Studio"
      : type === "traffic"
        ? "Google Search Console"
        : type === "revenue"
          ? category === "websites"
            ? "Google AdSense"
            : ""
          : ""
  );
  const usable = videos.filter((v) => v.status !== "rejected" && v.checks.includes(type));
  const [videoId, setVideoId] = useState(usable[0]?.id ?? "");
  const [callDate, setCallDate] = useState("");
  const [sawLive, setSawLive] = useState(false);
  const [gaMatches, setGaMatches] = useState(false);
  // 28 Dec 2026 (owner): ownership methods in the category's order; all stay available.
  const methods = type === "ownership" ? orderOwnershipMethods(METHODS_AVAILABLE_NOW.ownership, category) : METHODS_AVAILABLE_NOW[type];
  const suggested = type === "ownership" ? ownershipGuide(category).methods : [];
  const firstUsable =
    methods.find((m) => (m !== "ga4_connected" || ga?.status === "active") && (m !== "youtube_connected" || yt?.status === "active")) ?? methods[0] ?? "";
  const [method, setMethod] = useState(firstUsable);
  const [askAfterReject, setAskAfterReject] = useState(true);
  const [right, setRight] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  // 26 Dec 2026 (owner decision): income and profit cannot be recorded from
  // documents any more; they wait for a connected income source.
  if (!methods.length) {
    return (
      <div className="mt-3 rounded-xl border border-rule bg-paper p-4 text-xs leading-relaxed text-ink">
        {type === "revenue"
          ? "Income is verified automatically when the seller connects an income source (Stripe, WooCommerce, YouTube, AdSense or AdMob, depending on the category). Until then buyers see it as reported by the seller."
          : "Profit is shown to buyers as reported by the seller, because expenses cannot be connected. Buyers examine it in the document room."}
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-rule bg-paper p-4">
      {type === "ownership" && (() => {
        const g = ownershipGuide(category);
        return (
          <div className="rounded-lg border border-brand/30 bg-brand-soft/40 p-3 text-xs leading-relaxed text-ink">
            <p className="font-semibold">For this category</p>
            {g.access && <p className="mt-1"><b>Access:</b> {g.access}</p>}
            <p className="mt-1"><b>Live call:</b> {g.liveCall}</p>
            <p className="mt-1"><b>Documents or screenshots:</b> {g.documents} If they don&rsquo;t hold up, reject them and ask for access or a live call.</p>
            <p className="mt-2 font-semibold">Before you verify, check</p>
            <ul className="ml-4 list-disc">
              {g.adminChecks.map((c) => <li key={c}>{c}</li>)}
              {method === "ownership_documents" && <li>A screenshot shows the account name, the page address or app name and nothing looks edited</li>}
            </ul>
          </div>
        );
      })()}
      <label className="block text-xs font-semibold text-ink-soft">
        How was it checked?
        <select className={`${input} mt-1`} value={method} onChange={(e) => setMethod(e.target.value)}>
          {methods.map((m) => (
            <option key={m} value={m}>
              {methodLabel(m)}{suggested.includes(m) ? " (suggested for this category)" : ""}
            </option>
          ))}
        </select>
      </label>

      {method === "gsc_connected" ? (
        <div className="space-y-2 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed text-ink">
            The seller connected the website&rsquo;s Google Search Console (signed in with Google, read-only).{" "}
            {type === "ownership"
              ? "It proves ownership only when the seller is a verified owner of the site and the site is this listing's website: see “What the seller sent” above."
              : "Traffic is usually verified automatically when the site matches; record it here if it wasn't. Clicks and impressions come from the connection."}
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={gaMatches} onChange={(e) => setGaMatches(e.target.checked)} />
            The connected Search Console site is this listing&rsquo;s website.
          </label>
          {type === "ownership" && <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
            Nothing in the listing suggests another owner, licence or platform rule that would block the sale.
          </label>}
        </div>
      ) : method === "youtube_connected" ? (
        <div className="space-y-2 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed text-ink">
            The seller connected the YouTube channel (signed in with Google, read-only). Confirm it is this listing&rsquo;s channel. Views and,
            for monetized channels, revenue are verified automatically from the same connection.
          </p>
          {yt ? (
            <div className="rounded-lg border border-rule bg-paper-raised px-3 py-2 text-xs leading-relaxed">
              <div>
                <b>YouTube connection:</b>{" "}
                <span className={yt.status === "active" ? "font-semibold text-brand-strong" : "font-semibold text-danger"}>{yt.status}</span>
              </div>
              <div>
                Channel: {yt.channel ?? "unknown"}
                {yt.handle ? ` (${yt.handle})` : ""}
              </div>
              <div>Listing channel URL: {yt.website ?? "not set"}</div>
              <div className={yt.matches ? "font-semibold text-brand-strong" : "font-semibold text-danger"}>
                {yt.matches ? "The connected channel matches the listing URL." : "The connected channel does not match the listing URL. Check before verifying."}
              </div>
              {yt.views !== null && <div>Views, last 12 months: {yt.views.toLocaleString("en-US")}</div>}
              <div>Revenue access: {yt.revenue ? "allowed" : "not allowed by the seller"}</div>
            </div>
          ) : (
            <p className="text-xs font-semibold text-danger">No YouTube connection on this listing. Ask the seller to connect it.</p>
          )}
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={gaMatches} onChange={(e) => setGaMatches(e.target.checked)} />
            The connected channel is this listing&rsquo;s channel (name, link and subscribers match).
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
            Nothing in the listing suggests another owner, licence or platform rule that would block the sale.
          </label>
        </div>
      ) : method === "ga4_connected" ? (
        <div className="space-y-2 text-sm text-ink">
          {type === "ownership" ? (
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed text-ink">
              The seller connected the website&rsquo;s Google Analytics (signed in with Google). Confirm the property matches the
              website. Other ways to check ownership: access given to support@durqo.com, documents in the seller&rsquo;s verified
              name, a Loom recording or a live call (choose above). Without any of these, ownership is confirmed at handover in the
              Transfer Room.
            </p>
          ) : (
            <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed text-ink">
              Traffic is verified from the website&rsquo;s Google Analytics, connected by the seller. Confirm the property matches the website and enter the months you looked at.
            </p>
          )}
          {ga ? (
            <div className="rounded-lg border border-rule bg-paper-raised px-3 py-2 text-xs leading-relaxed">
              <div>
                <b>Google Analytics connection:</b>{" "}
                <span className={ga.status === "active" ? "font-semibold text-brand-strong" : "font-semibold text-danger"}>{ga.status}</span>
              </div>
              <div>Property: {ga.propertyName ?? "not chosen yet"}{ga.accountName ? ` (account ${ga.accountName})` : ""}</div>
              <div>Listing website: {ga.website ?? "not set"}</div>
            </div>
          ) : (
            <p className="text-xs font-semibold text-danger">No Google Analytics connection on this listing. Ask the seller to connect it from their listing.</p>
          )}
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={gaMatches} onChange={(e) => setGaMatches(e.target.checked)} />
            The connected Analytics property belongs to this listing&rsquo;s website (name and traffic match).
          </label>
          {type === "ownership" && (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
              Nothing in the listing suggests another owner, licence or platform rule that would block the sale.
            </label>
          )}
          {type === "traffic" && (
            <PeriodChooser type={type} from={from} to={to} setFrom={setFrom} setTo={setTo} />
          )}
        </div>
      ) : method === "durqo_access" ? (
        <div className="space-y-3 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed">
            The seller added <b>support@durqo.com</b> to their account (Google Analytics, Search Console, AdSense, Shopify ...). Open it with
            that access and check it yourself. Buyers will see &ldquo;Checked by Durqo with access the seller gave&rdquo;.
          </p>
          <label className="block text-xs font-semibold text-ink-soft">
            Which account did you open?
            <input className={`${input} mt-1`} maxLength={80} value={accessAccount} onChange={(e) => setAccessAccount(e.target.value)} placeholder="e.g. Google Search Console for example.com" />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={sawLive} onChange={(e) => setSawLive(e.target.checked)} />
            I opened the account with Durqo&rsquo;s access and checked it myself.
          </label>
          {type === "ownership" ? (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
              The account belongs to this listing&rsquo;s business, and nothing suggests another owner or a rule that blocks the sale.
            </label>
          ) : (
            <PeriodChooser type={type} from={from} to={to} setFrom={setFrom} setTo={setTo} />
          )}
        </div>
      ) : method === "proof_screenshots" ? (
        <div className="space-y-3 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed">
            For businesses that can&rsquo;t be connected. Compare the seller&rsquo;s uploaded screenshots with the monthly
            {type === "traffic" ? " visitor" : type === "profit" ? " income and expense" : " income"} figures they entered. Look for edited
            numbers, mismatched dates or currencies, and cropped account names. Screenshots can be edited, so ask for a recording
            or a live call if anything looks wrong. Buyers will see &ldquo;Seller&rsquo;s screenshots and records reviewed by Durqo&rdquo;.
          </p>
          {myProofs.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {myProofs.map((p) => (
                <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-rule bg-paper-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Seller's proof screenshot" className="h-20 w-full object-cover" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs font-semibold text-danger">No screenshots uploaded for this check.</p>
          )}
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={proofMatches} onChange={(e) => setProofMatches(e.target.checked)} />
            The screenshots match the months and figures the seller entered, and nothing looks edited.
          </label>
          <PeriodChooser type={type} from={from} to={to} setFrom={setFrom} setTo={setTo} />
        </div>
      ) : method === "ownership_documents" ? (
        <div className="space-y-3 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed">
            Documents the seller uploaded privately: domain registration, hosting invoice, trade licence or company registration,
            app-store developer account. Accept only if the name on them matches the seller&rsquo;s verified ID and they are for this
            business. Look for edited text or mismatched dates. Buyers will see &ldquo;Ownership documents in the seller&rsquo;s
            verified name, checked by Durqo&rdquo;.
          </p>
          <div className="rounded-lg border border-rule bg-paper-raised px-3 py-2 text-xs">
            Seller&rsquo;s ID:{" "}
            {sellerId.idVerified ? (
              <b className="text-brand-strong">verified{sellerId.legalName ? `, legal name ${sellerId.legalName}` : " (legal name not recorded: compare with the ID documents)"}</b>
            ) : (
              <b className="text-danger">not verified yet. Verify the seller&rsquo;s ID first.</b>
            )}
          </div>
          {usableDocs.length ? (
            <ul className="space-y-2">
              {usableDocs.map((d) => (
                <li key={d.id} className="rounded-lg border border-rule bg-paper-raised p-2.5 text-xs">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={docIds.includes(d.id)}
                      onChange={(e) => setDocIds((v) => (e.target.checked ? [...v, d.id] : v.filter((x) => x !== d.id)))}
                    />
                    <span>
                      <b>{DOC_TYPE_LABEL[d.doc_type as OwnershipDocType] ?? d.doc_type}</b> · {d.name} · {dateLabel(d.created_at)} · {d.status}
                      {d.note ? <span className="block text-ink-soft">Seller: {d.note}</span> : null}
                    </span>
                  </label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const url = unwrapAction(await openOwnershipDoc(listingId, d.id));
                          window.open(url, "_blank", "noopener");
                        } catch (e) {
                          setErr(e instanceof Error ? e.message : "Couldn't open it.");
                        }
                      }}
                      className="font-semibold text-brand-hover underline"
                    >
                      Open (5-minute link)
                    </button>
                    {d.status === "pending" && (
                      <>
                        <input
                          className="rounded border border-rule bg-paper px-2 py-1 text-xs"
                          placeholder="Reason, if rejecting"
                          value={rejectFor[d.id] ?? ""}
                          onChange={(e) => setRejectFor((r) => ({ ...r, [d.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              unwrapAction(await rejectOwnershipDoc(listingId, d.id, rejectFor[d.id] ?? ""));
                              // 28 Dec 2026 (owner): a rejected document or screenshot leads to access or a live call.
                              if (askAfterReject) {
                                unwrapAction(await requestStrongerProof(listingId, { checks: ["ownership"], options: ["access", "live_call"], note: rejectFor[d.id] || undefined }));
                              }
                              onDone();
                            } catch (e) {
                              setErr(e instanceof Error ? e.message : "Couldn't reject it.");
                            }
                          }}
                          className="font-semibold text-danger"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
              <li className="px-3 py-2">
                <label className="flex items-start gap-2 text-xs text-ink-soft">
                  <input type="checkbox" className="mt-0.5 accent-brand-strong" checked={askAfterReject} onChange={(e) => setAskAfterReject(e.target.checked)} />
                  When I reject one, also ask the seller for access or a live call
                </label>
              </li>
            </ul>
          ) : (
            <p className="text-xs font-semibold text-danger">No ownership documents or screenshots yet. The seller uploads them from their listing&rsquo;s &ldquo;Get verified&rdquo; card.</p>
          )}
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={nameMatches} onChange={(e) => setNameMatches(e.target.checked)} />
            The name on the document(s) matches the seller&rsquo;s verified ID.
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={docForBusiness} onChange={(e) => setDocForBusiness(e.target.checked)} />
            The document(s) are for this listing&rsquo;s business (same domain, app or company), and nothing looks edited.
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
            Nothing suggests another owner, licence or platform rule that would block the sale.
          </label>
        </div>
      ) : method === "live_call" ? (
        <div className="space-y-3 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed">
            Live video call with the seller (Google Meet, WhatsApp, Zoom). Approve only what you saw yourself: the seller logged in
            live, refreshed the pages, and the dates were visible. Write what you saw in the internal notes. Buyers will see
            &ldquo;Checked on a live video call with Durqo&rdquo; and the date.
          </p>
          <label className="block text-xs font-semibold text-ink-soft">
            Date of the call (today if left empty)
            <input type="date" className={`${input} mt-1 w-48`} value={callDate} onChange={(e) => setCallDate(e.target.value)} />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={sawLive} onChange={(e) => setSawLive(e.target.checked)} />
            I saw the seller log in live and checked this myself.
          </label>
          {type === "ownership" ? (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
              Nothing suggests another owner, licence or platform rule that would block the sale.
            </label>
          ) : (
            <PeriodChooser type={type} from={from} to={to} setFrom={setFrom} setTo={setTo} />
          )}
        </div>
      ) : (
        <div className="space-y-3 text-sm text-ink">
          <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-relaxed">
            Screen recording (Loom) sent by the seller. Accept it only if the seller logs in during the recording, the address bar
            and dates are visible, pages are refreshed, and it starts with &ldquo;Durqo&rdquo; and the date. Buyers will see
            &ldquo;Screen recording reviewed by Durqo&rdquo;.
          </p>
          {usable.length ? (
            <label className="block text-xs font-semibold text-ink-soft">
              Which recording?
              <select className={`${input} mt-1`} value={videoId} onChange={(e) => setVideoId(e.target.value)}>
                {usable.map((v) => (
                  <option key={v.id} value={v.id}>
                    {dateLabel(v.created_at)} · {v.checks.map((c) => CHECK_LABELS[c as CheckType] ?? c).join(", ")} · {v.status}
                  </option>
                ))}
              </select>
              {videoId && (
                <a href={usable.find((v) => v.id === videoId)?.video_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-semibold text-brand-hover underline">
                  Watch it on Loom
                </a>
              )}
            </label>
          ) : (
            <p className="text-xs font-semibold text-danger">No recording for this check yet. The seller sends one from their listing&rsquo;s edit page.</p>
          )}
          {type === "ownership" ? (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={right} onChange={(e) => setRight(e.target.checked)} />
              The seller logged in to the account that controls this business, and nothing suggests another owner or a rule that blocks the sale.
            </label>
          ) : (
            <PeriodChooser type={type} from={from} to={to} setFrom={setFrom} setTo={setTo} />
          )}
        </div>
      )}

      <label className="block text-xs font-semibold text-ink-soft">
        Shown to buyers (short, no private details)
        <input className={`${input} mt-1`} maxLength={240} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Leave empty to use the standard text" />
      </label>
      <label className="block text-xs font-semibold text-ink-soft">
        Internal notes (admins only, optional{method === "live_call" ? ": what you saw on the call" : method === "ownership_documents" ? ": what the documents show" : ""})
        <textarea className={`${input} mt-1`} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setErr("");
              try {
                unwrapAction(await recordListingCheck({
                  listingId,
                  type,
                  method,
                  assetControl: type === "ownership",
                  gaPropertyMatches: gaMatches,
                  rightToSell: right,
                  periodStart: from,
                  periodEnd: to,
                  publicSummary: summary,
                  internalNotes: notes,
                  videoId: method === "video_walkthrough" ? videoId : undefined,
                  callDate: method === "live_call" ? callDate : undefined,
                  sawLive: method === "live_call" || method === "durqo_access" ? sawLive : undefined,
                  accessAccount: method === "durqo_access" ? accessAccount : undefined,
                  proofMatches: method === "proof_screenshots" ? proofMatches : undefined,
                  docIds: method === "ownership_documents" ? docIds : undefined,
                  nameMatchesId: method === "ownership_documents" ? nameMatches : undefined,
                  docMatchesBusiness: method === "ownership_documents" ? docForBusiness : undefined,
                }));
                onDone();
              } catch (e) {
                setErr(e instanceof Error ? e.message : "Couldn't save.");
              }
            })
          }
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {pending ? "Saving…" : `Mark ${CHECK_LABELS[type].toLowerCase()} verified`}
        </button>
        <button type="button" onClick={onDone} className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink">
          Cancel
        </button>
      </div>
    </div>
  );
}

function CheckBlock({ listingId, type, rows, publicState, ga, yt = null, videos, proofs, docs, sellerId, category = null }: { category?: string | null; listingId: string; type: CheckType; rows: AdminCheckRow[]; publicState: string; ga: AdminGaConnection; yt?: AdminYtConnection; videos: AdminVideoRow[]; proofs: AdminProofImage[]; docs?: AdminOwnershipDoc[]; sellerId?: AdminSellerId }) {
  const [open, setOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const active = rows.find((r) => r.status === "verified" && (!r.expires_at || new Date(r.expires_at) > new Date()));
  const stateText: Record<string, string> = {
    verified: "Verified",
    not_verified: "Not verified",
    expired: "Expired",
    invalidated: "Needs re-check",
    not_applicable: "Not applicable (pre-revenue)",
  };

  return (
    <div className="border-t border-rule px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">{CHECK_LABELS[type]}</p>
          <p className={`text-xs font-semibold ${publicState === "verified" ? "text-brand-hover" : publicState === "expired" || publicState === "invalidated" ? "text-[#B45309]" : "text-ink-faint"}`}>
            {stateText[publicState] ?? publicState}
          </p>
        </div>
        <div className="flex gap-2">
          {active && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setRevoking((r) => !r)}
              className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-danger"
            >
              Revoke
            </button>
          )}
          <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand">
            {active ? "Record new check" : "Record check"}
          </button>
        </div>
      </div>
      {active && (
        <p className="mt-2 text-xs leading-5 text-ink-soft">
          {methodLabel(active.method)}
          {active.period_start ? ` · ${periodLabel(active.period_start, active.period_end)}` : ""} · checked {dateLabel(active.verified_at)}
          {active.verifier_name ? ` by ${active.verifier_name}` : ""}
          {type !== "ownership" && isStaleCheck(active.verified_at) ? " · checked 6+ months ago (seller was reminded)" : ""}
          {active.internal_notes ? <span className="block text-ink-faint">Note: {active.internal_notes}</span> : null}
        </p>
      )}
      {revoking && active && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input className={`${input} min-w-[220px] flex-1`} placeholder="Reason for revoking (kept in the audit history)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setErr("");
                try {
                  unwrapAction(await endListingCheck(listingId, active.id, reason));
                  setRevoking(false);
                  setReason("");
                } catch (e) {
                  setErr(e instanceof Error ? e.message : "Couldn't revoke.");
                }
              })
            }
            className="rounded-lg bg-danger px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            Revoke check
          </button>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      {open && <RecordForm listingId={listingId} type={type} ga={ga} yt={yt} videos={videos} proofs={proofs} docs={docs} sellerId={sellerId} category={category} onDone={() => setOpen(false)} />}
    </div>
  );
}

const ASK_OPTIONS: { v: string; label: string }[] = [
  { v: "connect", label: "Connect an account (e.g. Google Analytics)" },
  { v: "access", label: "Give Durqo access to the account" },
  { v: "video", label: "Send a Loom screen recording" },
  { v: "live_call", label: "Join a live video call" },
];

// 26 Dec 2026: when the seller's screenshots don't look authentic, ask for
// stronger proof. Emailed to the seller; the listing stays live.
function AskForProof({ listingId, requests }: { listingId: string; requests: AdminProofRequest[] }) {
  const [open, setOpen] = useState(false);
  const [checks, setChecks] = useState<CheckType[]>([]);
  const [opts, setOpts] = useState<string[]>(["connect", "video", "live_call"]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const openReqs = requests.filter((r) => !r.resolved_at);
  return (
    <div className="border-t border-rule px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">Not convinced by the screenshots?</p>
          <p className="text-xs text-ink-faint">Ask the seller to connect, send a recording or join a live call. The listing stays live.</p>
        </div>
        <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg border border-rule px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand">
          Ask for stronger proof
        </button>
      </div>
      {openReqs.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-ink-soft">
          {openReqs.map((r) => (
            <li key={r.id}>
              Waiting since {dateLabel(r.created_at)}: {r.checks.map((c) => CHECK_LABELS[c as CheckType] ?? c).join(", ")} · {r.options.join(", ")}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-rule bg-paper p-4 text-sm">
          <div>
            <p className="text-xs font-semibold text-ink-soft">Which checks?</p>
            <div className="mt-1 flex flex-wrap gap-3">
              {TYPES.map((t) => (
                <label key={t} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={checks.includes(t)} onChange={(e) => setChecks((c) => (e.target.checked ? [...c, t] : c.filter((x) => x !== t)))} />
                  {CHECK_LABELS[t]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-soft">Ways the seller can prove it</p>
            <div className="mt-1 space-y-1">
              {ASK_OPTIONS.map((o) => (
                <label key={o.v} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={opts.includes(o.v)} onChange={(e) => setOpts((c) => (e.target.checked ? [...c, o.v] : c.filter((x) => x !== o.v)))} />
                  {o.label}
                </label>
              ))}
            </div>
          </div>
          <label className="block text-xs font-semibold text-ink-soft">
            Message to the seller (optional, polite; no accusations)
            <textarea className={`${input} mt-1`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The dates on the income screenshots are not visible." />
          </label>
          {err && <p className="text-sm text-danger">{err}</p>}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setErr("");
                try {
                  unwrapAction(await requestStrongerProof(listingId, { checks, options: opts, note }));
                  setOpen(false);
                  setChecks([]);
                  setNote("");
                } catch (e) {
                  setErr(e instanceof Error ? e.message : "Couldn't send.");
                }
              })
            }
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {pending ? "Sending…" : "Email the seller"}
          </button>
        </div>
      )}
    </div>
  );
}

function VideoList({ listingId, videos }: { listingId: string; videos: AdminVideoRow[] }) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="border-t border-rule px-5 py-4">
      <p className="text-sm font-semibold text-ink">Screen recordings from the seller</p>
      <p className="text-xs text-ink-faint">Accept one by recording a check below with &ldquo;Screen recording reviewed by Durqo&rdquo;.</p>
      <ul className="mt-2 space-y-2 text-sm">
        {videos.map((v) => (
          <li key={v.id} className="rounded-lg border border-rule bg-paper px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {dateLabel(v.created_at)} · {v.checks.map((c) => CHECK_LABELS[c as CheckType] ?? c).join(", ")} ·{" "}
                <a href={v.video_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-hover underline">Watch</a>
              </span>
              <span className="flex items-center gap-2">
                <span className={`text-xs font-semibold ${v.status === "accepted" ? "text-brand-strong" : v.status === "rejected" ? "text-danger" : "text-ink-soft"}`}>{v.status}</span>
                {v.status === "pending" && (
                  <button type="button" onClick={() => setRejecting(rejecting === v.id ? null : v.id)} className="rounded-lg border border-rule px-2 py-1 text-xs font-semibold text-ink-soft hover:text-danger">
                    Not accepted
                  </button>
                )}
              </span>
            </div>
            {v.note && <p className="mt-1 text-xs text-ink-soft">Seller: {v.note}</p>}
            {v.review_note && <p className="mt-1 text-xs text-ink-soft">Review: {v.review_note}</p>}
            {rejecting === v.id && (
              <div className="mt-2 flex flex-wrap gap-2">
                <input className={`${input} min-w-[220px] flex-1`} placeholder="Why (the seller sees this), e.g. address bar not visible" value={why} onChange={(e) => setWhy(e.target.value)} />
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      setErr("");
                      try {
                        unwrapAction(await rejectVerificationVideo(listingId, v.id, why));
                        setRejecting(null);
                        setWhy("");
                      } catch (e) {
                        setErr(e instanceof Error ? e.message : "Couldn't save.");
                      }
                    })
                  }
                  className="rounded-lg bg-danger px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  Send to seller
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}

export default function AdminVerificationCard({
  listingId,
  verification,
  rows,
  events,
  ga = null,
  yt = null,
  evidence = null,
  videos = [],
  proofs = [],
  requests = [],
  ownershipDocs = [],
  sellerId = { idVerified: false, legalName: null },
  category = null,
}: {
  category?: string | null;
  listingId: string;
  verification: ListingVerification;
  rows: AdminCheckRow[];
  events: AdminEventRow[];
  ga?: AdminGaConnection;
  yt?: AdminYtConnection;
  evidence?: SellerEvidence | null;
  videos?: AdminVideoRow[];
  proofs?: AdminProofImage[];
  requests?: AdminProofRequest[];
  ownershipDocs?: AdminOwnershipDoc[];
  sellerId?: AdminSellerId;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const missing = missingForBadge(verification);
  // 26 Dec 2026 (owner): only checks that exist for this business are needed.
  const applies = checksThatApply(verification);
  const notNeeded = TYPES.filter((t) => !applies.includes(t));

  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F3F5F7] text-brand-hover ring-1 ring-[#E8EBEF]">
            <ShieldCheck size={17} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Verification</h2>
            <p className="text-xs text-ink-faint">
              {verification.isVerified ? "Meets every requirement for the Verified badge." : `Not Verified yet. Needed: ${missing.join(", ") || "—"}`}
            </p>
          </div>
        </div>
        {verification.isVerified ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
            <BadgeCheck size={14} fill="#10B981" className="text-white" aria-hidden /> Verified listing
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#334155]">
            <FileSearch size={14} aria-hidden /> Reviewed by Durqo
          </span>
        )}
      </div>

      <div className="grid gap-2 border-t border-rule px-5 py-4 text-sm sm:grid-cols-3">
        <p>
          <span className="block text-xs font-semibold text-ink-faint">Listing review</span>
          {verification.reviewed ? "Live (reviewed)" : "Not live"}
        </p>
        <p>
          <span className="block text-xs font-semibold text-ink-faint">Seller identity</span>
          {verification.identityVerified ? "Verified" : "Not verified yet (needed before payout and NDAs, not for the badge)"}
        </p>
        <label className="block">
          <span className="block text-xs font-semibold text-ink-faint">Revenue status</span>
          <select
            className={`${input} mt-1`}
            disabled={pending}
            value={verification.revenueStatus ?? ""}
            onChange={(e) => {
              const v = (e.target.value || null) as RevenueStatus | null;
              start(async () => {
                setErr("");
                try {
                  unwrapAction(await setRevenueStatus(listingId, v));
                } catch (x) {
                  setErr(x instanceof Error ? x.message : "Couldn't save.");
                }
              });
            }}
          >
            <option value="">Not set{verification.reportsIncome ? " (seller reports revenue)" : " (no revenue reported)"}</option>
            {(Object.keys(REVENUE_STATUS_LABELS) as RevenueStatus[]).map((k) => (
              <option key={k} value={k}>
                {REVENUE_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        {err && <p className="text-sm text-danger sm:col-span-3">{err}</p>}
      </div>

      {evidence && <SellerEvidencePanel listingId={listingId} e={evidence} />}
      {videos.length > 0 && <VideoList listingId={listingId} videos={videos} />}
      <AskForProof listingId={listingId} requests={requests} />

      <p className="border-t border-rule bg-paper px-5 py-2.5 text-xs text-ink-soft">
        Checks this business needs: <b className="text-ink">{applies.map((t) => CHECK_LABELS[t]).join(", ")}</b>
        {notNeeded.length > 0 &&
          ` · Nothing to check for ${notNeeded.map((t) => CHECK_LABELS[t].toLowerCase()).join(" or ")} (${notNeeded
            .map((t) => (t === "revenue" ? (verification.revenueStatus === "pre_revenue" ? "pre-revenue" : "no revenue reported") : "no traffic data"))
            .join(", ")}). You can still record one if the seller shows it.`}
      </p>
      {TYPES.map((t) => (
        <CheckBlock key={t} listingId={listingId} type={t} ga={ga} yt={yt} videos={videos} proofs={proofs} docs={ownershipDocs} sellerId={sellerId} category={category} rows={rows.filter((r) => r.check_type === t)} publicState={verification.checks[t].state} />
      ))}

      <div className="border-t border-rule px-5 py-3">
        <button type="button" onClick={() => setShowHistory((s) => !s)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
          <History size={14} /> Audit history ({events.length})
          <ChevronDown size={14} className={showHistory ? "rotate-180" : ""} />
        </button>
        {showHistory && (
          <ul className="mt-2 space-y-1 text-xs text-ink-soft">
            {events.map((e) => (
              <li key={e.id}>
                {dateLabel(e.created_at)} · {e.check_type ? CHECK_LABELS[e.check_type as CheckType] ?? e.check_type : ""} · {e.event.replace(/_/g, " ")}
                {e.reason ? ` · ${e.reason}` : ""}
              </li>
            ))}
            {!events.length && <li>No verification history yet.</li>}
          </ul>
        )}
      </div>
    </section>
  );
}
