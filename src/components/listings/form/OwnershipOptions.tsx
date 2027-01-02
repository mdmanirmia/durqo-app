"use client";

import { Check, Plug } from "lucide-react";
import OwnershipDocsSection, { type SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import LiveCallRequest from "@/components/dashboard/LiveCallRequest";
import { RecordingForm } from "@/components/dashboard/GetVerifiedCard";
import DraftGate from "@/components/listings/form/DraftGate";
import { OptionBox } from "@/components/listings/form/RevenueVerifyOptions";
import { ownershipGuide, OWNERSHIP_DOCS_RULE } from "@/lib/ownership-guide";

function Connected({ label }: { label: string }) {
  return (
    <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-brand-strong">
      <Check size={15} aria-hidden /> {label}
    </p>
  );
}

// The connect buttons live in their data sections above; this scrolls there.
function JumpButton({ target, label }: { target: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" })}
      className="mt-2 inline-flex items-center gap-2 rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand hover:text-brand-strong"
    >
      <Plug size={15} aria-hidden /> {label}
    </button>
  );
}

// 28 Dec 2026 (owner): the Business ownership card of the Add New Business
// form, Option 1-4 with each option's upload or button right under it.
// Wording follows the chosen category (ownership-guide.ts).
export default function OwnershipOptions({
  categoryId,
  hasSeoData,
  gaConnected,
  youtubeConnected = false,
  gscConnected = false,
  gscAccessConfirmed,
  setGscAccessConfirmed,
  draftId,
  ensureDraft,
  docs,
  reloadDraft,
}: {
  categoryId: string;
  hasSeoData: boolean;
  gaConnected: boolean;
  youtubeConnected?: boolean;
  /** 30 Dec 2026: Search Console connected in this form (owner = automatic ownership). */
  gscConnected?: boolean;
  gscAccessConfirmed: boolean;
  setGscAccessConfirmed: (v: boolean) => void;
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  docs: SellerOwnershipDoc[];
  reloadDraft: () => void;
}) {
  const g = ownershipGuide(categoryId);
  // 2 Jan 2027 (owner): "Ownership verification e 1 e connection methods
  // thakbe tarpor por others gulo". Connections come first as Option 1
  // (Search Console and Analytics for websites and other SEO categories,
  // YouTube for channels); access, documents, call and Loom follow.
  const isYoutube = categoryId === "youtube-channels";
  const canConnect = hasSeoData || isYoutube;
  const n = (i: number) => (canConnect ? i + 1 : i);
  return (
    <div>
      <p className="text-xs text-ink-faint">Use one option or more. Each option has its own upload or button right under it.</p>
      {canConnect && (
        <OptionBox n={1} title="Connect your account" tag="Automatic" active={gscConnected || gaConnected || youtubeConnected}>
          {isYoutube ? (
            <>
              <p className="mt-1 text-[13px] leading-5 text-ink-soft">
                Connect <b>YouTube</b> (sign in with Google, read-only): the connected channel verifies ownership automatically.
              </p>
              {youtubeConnected ? (
                <Connected label="YouTube channel is connected" />
              ) : (
                <JumpButton target="connect-youtube" label="Connect YouTube" />
              )}
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] leading-5 text-ink-soft">
                Connect <b>Google Search Console</b> (read-only): if Google shows you as a verified owner of the website and it matches this
                listing&rsquo;s website, ownership is verified automatically.
              </p>
              {gscConnected ? (
                <Connected label="Google Search Console is connected" />
              ) : (
                <JumpButton target="connect-gsc" label="Connect Google Search Console" />
              )}
              <p className="mt-3 text-[13px] leading-5 text-ink-soft">
                You can also connect <b>Google Analytics</b>: Durqo&rsquo;s team then checks ownership in it.
              </p>
              {gaConnected ? (
                <Connected label="Google Analytics is connected" />
              ) : (
                <JumpButton target="connect-ga" label="Connect Google Analytics" />
              )}
            </>
          )}
        </OptionBox>
      )}
      {g.access && (
        <OptionBox n={n(1)} title="Give Durqo access" tag={canConnect ? undefined : "Strongest"} active={hasSeoData && gscAccessConfirmed}>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">{g.access}</p>
          {hasSeoData ? (
            <label className="mt-2 flex items-start gap-2.5 text-sm text-ink-soft">
              <input type="checkbox" checked={gscAccessConfirmed} onChange={(e) => setGscAccessConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
              <span>
                I&rsquo;ve added <span className="mono text-ink">support@durqo.com</span> to this site&rsquo;s Search Console
              </span>
            </label>
          ) : (
            <p className="mt-2 text-xs text-ink-faint">
              Once you&rsquo;ve added <span className="mono text-ink">support@durqo.com</span>, Durqo checks it during review.
            </p>
          )}
        </OptionBox>
      )}
      <OptionBox n={n(g.access ? 2 : 1)} title="Documents or screenshots" active={docs.length > 0}>
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">
          {g.documents} {OWNERSHIP_DOCS_RULE} Private: only Durqo&rsquo;s review team sees these.
        </p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Upload a document or screenshot">
          {(id) => <OwnershipDocsSection listingId={id} docs={docs} bare onChanged={reloadDraft} />}
        </DraftGate>
      </OptionBox>
      <OptionBox n={n(g.access ? 3 : 2)} title="Live video call">
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">{g.liveCall}</p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Ask for a live call">
          {(id) => <LiveCallRequest listingId={id} fixed="ownership" bare />}
        </DraftGate>
      </OptionBox>
      <OptionBox n={n(g.access ? 4 : 3)} title="Screen recording (Loom)">
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">Log in to the account that controls the business on camera, address bar visible.</p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Add a Loom recording">
          {(id) => <RecordingForm listingId={id} check="ownership" />}
        </DraftGate>
      </OptionBox>
    </div>
  );
}
