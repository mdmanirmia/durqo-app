"use client";

import { Check } from "lucide-react";
import OwnershipDocsSection, { type SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import LiveCallRequest from "@/components/dashboard/LiveCallRequest";
import { RecordingForm } from "@/components/dashboard/GetVerifiedCard";
import DraftGate from "@/components/listings/form/DraftGate";
import { OptionBox } from "@/components/listings/form/RevenueVerifyOptions";
import { ownershipGuide, OWNERSHIP_DOCS_RULE } from "@/lib/ownership-guide";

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
  return (
    <div>
      <p className="text-xs text-ink-faint">Use one option or more. Each option has its own upload or button right under it.</p>
      {g.access && (
        <OptionBox n={1} title="Give Durqo access" tag="Strongest" active={gaConnected || youtubeConnected || gscConnected || (hasSeoData && gscAccessConfirmed)}>
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">{g.access}</p>
          {youtubeConnected && (
            <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-brand-strong">
              <Check size={15} aria-hidden /> YouTube channel is connected above
            </p>
          )}
          {hasSeoData ? (
            <>
              <p className="mt-2 text-[13px] leading-5 text-ink-soft">
                Connect <b>Google Search Console</b> in the traffic section above: if Google shows you as a verified owner of the website and it
                matches this listing&rsquo;s website, ownership is verified automatically.
              </p>
              {gscConnected && (
                <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-brand-strong">
                  <Check size={15} aria-hidden /> Google Search Console is connected above
                </p>
              )}
              {gaConnected && (
                <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-brand-strong">
                  <Check size={15} aria-hidden /> Google Analytics is connected above
                </p>
              )}
              <label className="mt-2 flex items-start gap-2.5 text-sm text-ink-soft">
                <input type="checkbox" checked={gscAccessConfirmed} onChange={(e) => setGscAccessConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
                <span>
                  I&rsquo;ve added <span className="mono text-ink">support@durqo.com</span> to this site&rsquo;s Search Console
                </span>
              </label>
            </>
          ) : (
            <p className="mt-2 text-xs text-ink-faint">
              Once you&rsquo;ve added <span className="mono text-ink">support@durqo.com</span>, Durqo checks it during review.
            </p>
          )}
        </OptionBox>
      )}
      <OptionBox n={g.access ? 2 : 1} title="Documents or screenshots" active={docs.length > 0}>
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">
          {g.documents} {OWNERSHIP_DOCS_RULE} Private: only Durqo&rsquo;s review team sees these.
        </p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Upload a document or screenshot">
          {(id) => <OwnershipDocsSection listingId={id} docs={docs} bare onChanged={reloadDraft} />}
        </DraftGate>
      </OptionBox>
      <OptionBox n={g.access ? 3 : 2} title="Live video call">
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">{g.liveCall}</p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Ask for a live call">
          {(id) => <LiveCallRequest listingId={id} fixed="ownership" bare />}
        </DraftGate>
      </OptionBox>
      <OptionBox n={g.access ? 4 : 3} title="Screen recording (Loom)">
        <p className="mt-1 text-[13px] leading-5 text-ink-soft">Log in to the account that controls the business on camera, address bar visible.</p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Add a Loom recording">
          {(id) => <RecordingForm listingId={id} check="ownership" />}
        </DraftGate>
      </OptionBox>
    </div>
  );
}
