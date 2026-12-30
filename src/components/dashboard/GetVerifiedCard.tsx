"use client";

import { cloneElement, isValidElement, useState, useTransition, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, ChevronDown, Clock3, FileText, KeyRound, LineChart, Mail, Plug, ShieldCheck, Video, Wallet } from "lucide-react";
import { submitVerificationVideo } from "@/app/dashboard/seller/listings/verification-video-actions";
import { CHECK_LABELS, VIDEO_INSTRUCTIONS, dataUpTo, methodLabel, periodLabel, type CheckType, type PublicCheck } from "@/lib/verification";
import { ownershipGuide, OWNERSHIP_DOCS_RULE } from "@/lib/ownership-guide";
import LiveCallRequest from "@/components/dashboard/LiveCallRequest";
import OwnershipDocsSection, { type SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import IncomeConnectSection, { type SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";
import GscConnectInForm from "@/components/listings/form/GscConnectInForm";
import YouTubeConnectInForm from "@/components/listings/form/YouTubeConnectInForm";

// Stable values so the YouTube card doesn't reload on every render.
const NO_MONTHS: string[] = [];
const NOOP = () => {};
import { connectNames } from "@/lib/income-sources";
import { CATEGORIES } from "@/lib/categories";

// Seller's "Get your listing verified" card on the listing edit page.
// 28 Dec 2026 (owner): one tab per check (Ownership, Revenue, Traffic). Each
// tab holds everything for that check in order, strongest first: connect or
// give access, documents/screenshots, a screen recording, a live call.

export type SellerProofRequest = { id: string; checks: string[]; options: string[]; note: string | null; created_at: string };
export type SellerVideoRow = { id: string; video_url: string; checks: string[]; status: string; review_note: string | null; created_at: string };
export type SellerCheckState = "verified" | "not_verified" | "expired" | "invalidated" | "not_applicable";

const TYPES: CheckType[] = ["ownership", "revenue", "traffic"];
const STATUS: Record<string, string> = { pending: "Waiting for review", accepted: "Accepted", rejected: "Not accepted" };
const ASK: Record<string, string> = { access: "give Durqo access to the account", connect: "connect the business's account", video: "send a Loom screen recording", live_call: "join a short live video call with Durqo" };
const TAB_ICON: Record<string, ReactNode> = { ownership: <ShieldCheck size={16} />, revenue: <Wallet size={16} />, traffic: <LineChart size={16} /> };
const field = "w-full rounded-lg border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none";
const MAILTO = (title: string) => `mailto:support@durqo.com?subject=${encodeURIComponent(title)}`;

function Method({ n, icon, title, tag, children }: { n: number; icon: ReactNode; title: string; tag?: string; children: ReactNode }) {
  return (
    <li className="relative rounded-xl border border-rule bg-paper p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-ink-faint">Option {n}</span>
            {tag && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-strong">{tag}</span>}
          </div>
          <p className="mt-0.5 text-[15px] font-semibold text-ink">{title}</p>
          <div className="mt-1.5 text-[13px] leading-5 text-ink-soft">{children}</div>
        </div>
      </div>
    </li>
  );
}

function StateChip({ state, waiting }: { state: SellerCheckState; waiting: boolean }) {
  if (state === "verified") return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-strong"><CheckCircle2 size={12} /> Verified</span>;
  if (waiting) return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]"><Clock3 size={12} /> In review</span>;
  return <span className="text-[11px] font-semibold text-ink-faint">Not verified</span>;
}

export function RecordingForm({ listingId, check }: { listingId: string; check: CheckType }) {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 space-y-2">
      <p>
        {VIDEO_INSTRUCTIONS[check]} Record with{" "}
        <a href="https://www.loom.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-hover underline">Loom</a> (free); start
        by saying &ldquo;Durqo&rdquo; and today&rsquo;s date.
      </p>
      <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Loom share link: https://www.loom.com/share/..." />
      <input className={field} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for Durqo (optional, e.g. which months you showed)" />
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await submitVerificationVideo({ listingId, url, checks: [check], note });
            if (r.ok) {
              setMsg({ ok: true, text: "Sent. Durqo will review it and let you know." });
              setUrl("");
              setNote("");
            } else setMsg({ ok: false, text: r.error ?? "Couldn't send." });
          })
        }
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
      >
        Send recording
      </button>
      {msg && <p className={`text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
    </div>
  );
}

function Recordings({ videos, check }: { videos: SellerVideoRow[]; check: CheckType }) {
  const mine = videos.filter((v) => v.checks.includes(check));
  if (!mine.length) return null;
  return (
    <ul className="mt-3 divide-y divide-rule rounded-lg border border-rule bg-paper-raised text-sm">
      {mine.map((v) => (
        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <a href={v.video_url} target="_blank" rel="noopener noreferrer" className="text-brand-hover underline">Your recording</a>
          <span className={`text-xs font-semibold ${v.status === "accepted" ? "text-brand-strong" : v.status === "rejected" ? "text-danger" : "text-ink-soft"}`}>
            {STATUS[v.status] ?? v.status}
            {v.status === "rejected" && v.review_note ? `: ${v.review_note}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function GetVerifiedCard({
  listingId,
  gaStatus,
  videos,
  requests = [],
  incomeConns = [],
  applies = TYPES,
  ownershipDocs = [],
  category = null,
  categoryName = null,
  states = {},
  connected = {},
  view = "tabs",
  check,
  details = {},
  jumpTo = {},
}: {
  /** 29 Dec 2026 (owner): where a check's click goes (section id), e.g. traffic →
   *  the Google Analytics or Search Console section. Default: verify-<check>. */
  jumpTo?: Partial<Record<CheckType, string>>;
  /** 28 Dec 2026 (owner): how each verified check was done (method, date, period). */
  details?: Partial<Record<CheckType, PublicCheck>>;
  /** 28 Dec 2026 (owner): "summary" = the status card at the top (click a check
   *  to jump to its options); "panel" = one check's options, shown inside the
   *  matching section of the edit form (Business Ownership, Proof of Revenue,
   *  Traffic Verification). */
  view?: "tabs" | "summary" | "panel";
  check?: CheckType;
  /** 28 Dec 2026 (owner): checks read from a working connection need no screenshots, Loom or call. */
  connected?: { revenue?: string | null; traffic?: string | null };
  category?: string | null;
  categoryName?: string | null;
  listingId: string;
  gaStatus: string | null;
  videos: SellerVideoRow[];
  requests?: SellerProofRequest[];
  incomeConns?: SellerIncomeConn[];
  applies?: CheckType[];
  ownershipDocs?: SellerOwnershipDoc[];
  states?: Partial<Record<CheckType, SellerCheckState>>;
}) {
  const tabs = TYPES.filter((t) => applies.includes(t));
  const [tab, setTab] = useState<CheckType>(tabs[0] ?? "ownership");
  const [openCheck, setOpenCheck] = useState<CheckType | null>(null);
  const g = ownershipGuide(category);
  // 30 Dec 2026 (owner: "all category wise toh all option dekhabe"): every
  // category whose listing form has Google Analytics and Search Console
  // (hasSeoData) gets those connections as verification options too, for
  // ownership as well as traffic, not only websites and e-commerce.
  const seo = CATEGORIES.find((c) => c.id === category)?.hasSeoData ?? false;
  const gaConnected = gaStatus === "active";
  const waiting = (t: CheckType) =>
    videos.some((v) => v.status === "pending" && v.checks.includes(t)) || (t === "ownership" && ownershipDocs.some((d) => d.status === "pending"));

  const gaLink = (
    <Link href={`/dashboard/seller/listings/ga-connect?listingId=${listingId}`} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
      <Plug size={14} /> {gaConnected ? "Manage Google Analytics" : "Connect Google Analytics"}
    </Link>
  );
  const emailDone = (what: string) => (
    <a href={MAILTO(what)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rule-strong px-3.5 py-2 text-sm font-semibold text-ink hover:bg-paper-sunk">
      <Mail size={14} /> I&rsquo;ve added Durqo: email support@durqo.com
    </a>
  );
  const emailDoneNote = <p className="mt-2 text-xs text-ink-faint">Durqo&rsquo;s team then checks it and emails you when it&rsquo;s verified.</p>;
  const call = (t: CheckType) => (
    <Method key={`call-${t}`} n={0} icon={<Video size={16} />} title="Live video call with Durqo">
      <p>{t === "ownership" ? g.liveCall : t === "revenue" ? "Open where the money arrives (bank, bKash, AdSense, store) and show the months you list." : "Open your analytics or platform statistics and show visitors for the months you list."} About 15 minutes; Durqo emails you to choose a time.</p>
      <div className="mt-3"><LiveCallRequest listingId={listingId} fixed={t} bare /></div>
    </Method>
  );

  // Numbered in order, so a tab can drop options it doesn't need.
  const numbered = (items: ReactNode[]) =>
    items.filter(isValidElement).map((el, i) => cloneElement(el as ReactElement<{ n: number }>, { n: i + 1, key: i }));

  const panels: Record<string, ReactNode[]> = {
    ownership: [
      seo ? (
        <Method key="m0" n={0} icon={<Plug size={16} />} title="Connect Google Search Console" tag="Automatic">
          <p className="mb-2">
            If Google shows you as a verified owner of the website and it matches your listing&rsquo;s website, business ownership is
            verified automatically, straight away.
          </p>
          <GscConnectInForm draftId={listingId} ensureDraft={async () => listingId} compact />
        </Method>
      ) : null,
      seo ? (
        <Method key="m0b" n={0} icon={<Plug size={16} />} title="Connect Google Analytics">
          <p>
            Status: <b className={gaConnected ? "text-brand-strong" : "text-ink"}>{gaConnected ? "connected" : gaStatus ? "needs reconnecting" : "not connected"}</b>.
            Durqo&rsquo;s team then checks ownership in it (traffic is verified automatically).
          </p>
          {gaLink}
        </Method>
      ) : null,
      g.access ? (
        <Method key="m1" n={0} icon={<KeyRound size={16} />} title="Give Durqo access" tag={seo ? undefined : "Strongest"}>
          <p>{g.access}</p>
          {emailDone("Access added for ownership check")}
          {emailDoneNote}
        </Method>
      ) : null,
      <Method key="m2" n={0} icon={<FileText size={16} />} title="Documents or screenshots">
        <p>{g.documents} {OWNERSHIP_DOCS_RULE} Files are private: only Durqo&rsquo;s team sees them.</p>
        <div className="mt-3"><OwnershipDocsSection listingId={listingId} docs={ownershipDocs} bare /></div>
      </Method>,
      <Method key="m3" n={0} icon={<Video size={16} />} title="Screen recording (Loom)">
        <RecordingForm listingId={listingId} check="ownership" />
        <Recordings videos={videos} check="ownership" />
      </Method>,
      call("ownership"),
    ],
    revenue: [
      <Method key="m4" n={0} icon={<Plug size={16} />} title="Connect where your money arrives" tag="Automatic">
        <p>{connectNames(category) || "Stripe"}: income is then read and verified automatically, straight away, and kept up to date.</p>
        <IncomeConnectSection listingId={listingId} conns={incomeConns} bare category={category} />
      </Method>,
      <Method key="m5" n={0} icon={<KeyRound size={16} />} title="Give Durqo view access">
        <p>Add <b>support@durqo.com</b> as a viewer in AdSense, your store or payment dashboard. Durqo checks the income there.</p>
        {emailDone("Access added for revenue check")}
        {emailDoneNote}
      </Method>,
      <Method key="m6" n={0} icon={<Video size={16} />} title="Screen recording (Loom)">
        <p className="mb-1">Best for income paid to a bank, bKash or Nagad.</p>
        <RecordingForm listingId={listingId} check="revenue" />
        <Recordings videos={videos} check="revenue" />
      </Method>,
      call("revenue"),
    ],
    traffic: [
      <Method key="m7" n={0} icon={<Plug size={16} />} title="Connect Google Analytics" tag="Automatic">
        <p>
          Visitors are then read and traffic is verified automatically, straight away. Status:{" "}
          <b className={gaConnected ? "text-brand-strong" : "text-ink"}>{gaConnected ? "connected" : gaStatus ? "needs reconnecting" : "not connected"}</b>
        </p>
        {gaLink}
      </Method>,
      // 28 Dec 2026 (owner): Search Console can be connected too (websites and other SEO categories).
      seo ? (
        <Method key="m7b" n={0} icon={<Plug size={16} />} title="Connect Google Search Console" tag="Automatic">
          <GscConnectInForm draftId={listingId} ensureDraft={async () => listingId} compact />
        </Method>
      ) : null,
      <Method key="m8" n={0} icon={<KeyRound size={16} />} title="Give Durqo view access">
        <p>Add <b>support@durqo.com</b> as a viewer in Google Analytics or Google Search Console.</p>
        {emailDone("Access added for traffic check")}
        {emailDoneNote}
      </Method>,
      <Method key="m9" n={0} icon={<Video size={16} />} title="Screen recording (Loom)">
        <RecordingForm listingId={listingId} check="traffic" />
        <Recordings videos={videos} check="traffic" />
      </Method>,
      call("traffic"),
    ],
  };

  const state = (t: CheckType) => (states[t] ?? "not_verified") as SellerCheckState;

  if (view === "summary") {
    const allVerified = tabs.length > 0 && tabs.every((t) => state(t) === "verified");
    const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null);
    return (
      <section id="get-verified" className="form-sec mb-6 overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-18px_rgba(15,23,42,0.28)]">
        <div className="form-sec-head flex items-start gap-4 border-b px-5 py-4 sm:px-6">
          <span aria-hidden className={`form-sec-num grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 ${allVerified ? "!border-brand !bg-brand !text-white" : ""}`}>
            <BadgeCheck size={17} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 className="text-lg font-bold leading-7 text-ink">{allVerified ? "Your listing is verified" : "Get your listing verified"}</h2>
            <p className="mt-0.5 text-sm leading-6 text-ink-soft">
              {allVerified
                ? "Every check for this business is done. Click a check to see how it was verified."
                : `Verified listings get more trust and more offers. Click a check to see how it was verified, or to go to its options below${categoryName ? ` for your ${categoryName} listing` : ""}.`}
            </p>
          </div>
        </div>
        <ul className="form-sec-body space-y-3 px-5 py-4 sm:px-6">
          {tabs.map((t) => {
            const ok = state(t) === "verified";
            const d = details[t];
            const open = openCheck === t;
            const upTo = dataUpTo(d?.periodEnd);
            return (
              <li key={t} className={`overflow-hidden rounded-xl border bg-paper-raised ${ok ? "border-brand/40" : "border-rule"}`}>
                <button
                  type="button"
                  aria-expanded={ok ? open : undefined}
                  onClick={() => (ok ? setOpenCheck(open ? null : t) : document.getElementById(jumpTo[t] ?? `verify-${t}`)?.scrollIntoView({ behavior: "smooth", block: "start" }))}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-paper"
                >
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${ok ? "bg-brand text-white" : "bg-paper-sunk text-ink-soft"}`}>{ok ? <CheckCircle2 size={17} /> : TAB_ICON[t]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{CHECK_LABELS[t]}</span>
                    <StateChip state={state(t)} waiting={waiting(t)} />
                  </span>
                  {ok ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong">
                      How it was verified <ChevronDown size={14} className={`transition ${open ? "rotate-180" : ""}`} />
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-brand-strong">Verify &darr;</span>
                  )}
                </button>
                {ok && open && (
                  <div className="border-t border-rule px-4 py-3 text-[13px] leading-6 text-ink-soft">
                    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
                      {d?.method && (<><dt className="font-semibold text-ink">Method</dt><dd>{d.methodLabel || methodLabel(d.method)}</dd></>)}
                      {d?.verifiedAt && (<><dt className="font-semibold text-ink">Verified on</dt><dd>{fmtDate(d.verifiedAt)}</dd></>)}
                      {d?.periodStart && d?.periodEnd && t !== "ownership" && (<><dt className="font-semibold text-ink">Period</dt><dd>{periodLabel(d.periodStart, d.periodEnd)}{upTo ? ` (data up to ${upTo})` : ""}</dd></>)}
                      {d?.summary && (<><dt className="font-semibold text-ink">Result</dt><dd>{d.summary}</dd></>)}
                    </dl>
                    <button type="button" onClick={() => document.getElementById(jumpTo[t] ?? `verify-${t}`)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="mt-2 text-xs font-semibold text-brand-strong hover:underline">
                      Send newer proof &darr;
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  if (view === "panel" && check) {
    const t = check;
    const reqs = requests.filter((r) => r.checks.includes(t));
    return (
      <div id={`verify-${t}`} className="scroll-mt-28 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-ink">Verify {CHECK_LABELS[t].toLowerCase()}</p>
          <StateChip state={state(t)} waiting={waiting(t)} />
        </div>
        {t === "ownership" && category === "youtube-channels" && (
          <div className="rounded-xl border border-rule bg-paper-raised p-4">
            <YouTubeConnectInForm draftId={listingId} ensureDraft={async () => listingId} monthKeys={NO_MONTHS} onState={NOOP} />
          </div>
        )}
        {state(t) === "verified" && (
          <p className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft/50 px-4 py-3 text-sm text-ink">
            <CheckCircle2 size={16} className="text-brand-strong" /> {CHECK_LABELS[t]} is verified. You can send newer proof any time.
          </p>
        )}
        {/* 30 Dec 2026 (owner): say plainly what is instant and what waits for Durqo's review. */}
        {state(t) !== "verified" && waiting(t) && (
          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">
            <Clock3 size={16} className="mt-0.5 shrink-0 text-[#B45309]" />
            <span>
              <b>In review.</b> Durqo&rsquo;s team is checking what you sent. You&rsquo;ll get an email as soon as it&rsquo;s verified, or if
              Durqo needs something else. Your listing stays live in the meantime.
            </span>
          </p>
        )}
        {state(t) !== "verified" && !waiting(t) && !(t !== "ownership" && connected[t as "revenue" | "traffic"]) && (
          <p className="rounded-xl border border-rule bg-paper px-4 py-3 text-[13px] leading-5 text-ink-soft">
            <b className="text-ink">How long it takes:</b> options marked <b className="text-ink">Automatic</b> verify straight away when you
            connect. Everything else is reviewed by Durqo&rsquo;s team, and you&rsquo;ll get an email as soon as it&rsquo;s verified.
          </p>
        )}
        {reqs.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink">
            <p className="font-semibold">Durqo asked for stronger proof</p>
            {reqs.map((r) => (
              <p key={r.id} className="mt-1 text-[13px] leading-5">
                Please {r.options.map((o) => ASK[o] ?? o).join(", or ")}.
                {r.note ? <span className="block italic text-ink-soft">&ldquo;{r.note}&rdquo;</span> : null}
              </p>
            ))}
            <p className="mt-1 text-xs text-ink-soft">Your listing stays live in the meantime.</p>
          </div>
        )}
        {t !== "ownership" && connected[t as "revenue" | "traffic"] ? (
          <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-ink">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-strong" />
            <span>
              <b>Connected:</b> {t === "revenue" ? "income" : "traffic"} is read from {connected[t as "revenue" | "traffic"]} every day and verified
              automatically. No screenshots, Loom video or live call needed.
            </span>
          </p>
        ) : (
          <ol className="space-y-3">{numbered(panels[t] ?? [])}</ol>
        )}
        {t !== "ownership" && !connected[t as "revenue" | "traffic"] && (
          <p className="text-xs leading-5 text-ink-faint">
            The {t === "revenue" ? "income" : "traffic"} screenshots you uploaded with your listing are checked by Durqo too. If they can&rsquo;t be confirmed, Durqo will ask for one of these options.
          </p>
        )}
      </div>
    );
  }

  const requestsFor = requests.filter((r) => r.checks.includes(tab));

  return (
    <section id="get-verified" className="form-sec mb-6 overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-18px_rgba(15,23,42,0.28)]">
      <div className="form-sec-head flex items-start gap-4 border-b px-5 py-4 sm:px-6">
        <span aria-hidden className="form-sec-num grid h-9 w-9 shrink-0 place-items-center rounded-full border-2">
          <BadgeCheck size={17} />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-lg font-bold leading-7 text-ink">Get your listing verified</h2>
          <p className="mt-0.5 text-sm leading-6 text-ink-soft">
            Verified listings get more trust and more offers. Pick a check below and choose one option{categoryName ? ` for your ${categoryName} listing` : ""}.
          </p>
        </div>
      </div>

      {/* 28 Dec 2026 (owner): a live YouTube listing can connect (or reconnect)
          its channel here too: ownership for an admin to confirm, views and,
          for monetized channels, revenue verified automatically, updated daily. */}
      {category === "youtube-channels" && (
        <div className="border-b border-rule p-5">
          <YouTubeConnectInForm draftId={listingId} ensureDraft={async () => listingId} monthKeys={NO_MONTHS} onState={NOOP} />
        </div>
      )}

      <div role="tablist" aria-label="Checks" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-rule bg-paper-sunk/60 px-3 pt-3">
        {tabs.map((t) => (
          <button type="button"
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px flex min-w-[9.5rem] flex-1 items-center gap-2.5 rounded-t-xl border px-4 py-3 text-left transition ${
              tab === t ? "border-rule border-b-paper-raised bg-paper-raised" : "border-transparent hover:bg-paper"
            }`}
          >
            <span className={`grid h-8 w-8 place-items-center rounded-lg ${tab === t ? "bg-brand text-white" : "bg-paper text-ink-soft"}`}>{TAB_ICON[t]}</span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold ${tab === t ? "text-ink" : "text-ink-soft"}`}>{CHECK_LABELS[t]}</span>
              <StateChip state={state(t)} waiting={waiting(t)} />
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" className="p-5">
        {state(tab) === "verified" && (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft/50 px-4 py-3 text-sm text-ink">
            <CheckCircle2 size={16} className="text-brand-strong" /> {CHECK_LABELS[tab]} is verified. You can send newer proof any time.
          </p>
        )}
        {requestsFor.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink">
            <p className="font-semibold">Durqo asked for stronger proof</p>
            {requestsFor.map((r) => (
              <p key={r.id} className="mt-1 text-[13px] leading-5">
                Please {r.options.map((o) => ASK[o] ?? o).join(", or ")}.
                {r.note ? <span className="block italic text-ink-soft">&ldquo;{r.note}&rdquo;</span> : null}
              </p>
            ))}
            <p className="mt-1 text-xs text-ink-soft">Your listing stays live in the meantime.</p>
          </div>
        )}
        {tab !== "ownership" && connected[tab as "revenue" | "traffic"] ? (
          <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-ink">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-strong" />
            <span>
              <b>Connected:</b> {tab === "revenue" ? "income" : "traffic"} is read from {connected[tab as "revenue" | "traffic"]} every day and verified
              automatically. No screenshots, Loom video or live call needed.
            </span>
          </p>
        ) : (
          <ol className="space-y-3">{numbered(panels[tab] ?? [])}</ol>
        )}
        {tab !== "ownership" && !connected[tab as "revenue" | "traffic"] && (
          <p className="mt-3 text-xs leading-5 text-ink-faint">
            The {tab === "revenue" ? "income" : "traffic"} screenshots you uploaded with your listing are checked by Durqo too. If they can&rsquo;t be confirmed, Durqo will ask for one of these options.
          </p>
        )}
      </div>
    </section>
  );
}
