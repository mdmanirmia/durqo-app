"use client";

import type { ReactNode } from "react";
import { Check, Trash2, Upload } from "lucide-react";
import IncomeConnectSection, { type SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";
import LiveCallRequest from "@/components/dashboard/LiveCallRequest";
import DraftGate from "@/components/listings/form/DraftGate";
import { incomeSources } from "@/lib/income-sources";
import { INCOME_PROVIDER_NAME } from "@/lib/income-sources";

export function OptionBox({ n, title, tag, active, children }: { n: number; title: string; tag?: string; active?: boolean; children: ReactNode }) {
  return (
    <div className={`mt-3 rounded-xl border p-4 ${active ? "border-2 border-brand-strong bg-brand-soft/20" : "border-rule bg-paper-raised"}`}>
      <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-ink">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-strong text-xs font-extrabold text-white">{n}</span>
        Option {n}: {title}
        {tag && <span className="rounded-full bg-brand-strong px-2 py-0.5 text-[11px] font-bold text-white">{tag}</span>}
      </p>
      {children}
    </div>
  );
}

const ACCEPT = ".pdf,.png,.jpg,.jpeg";

// 28 Dec 2026 (owner): "Proof of Revenue er data dibe and Verify the Revenue
// er under option gulo asbe": each option has its own upload or button right
// under it. Option 1 keeps the existing public Proof of Revenue gallery and
// adds one slot per month.
export default function RevenueVerifyOptions({
  months,
  monthFiles,
  setMonthFiles,
  otherFiles,
  setOtherFiles,
  loomUrl,
  setLoomUrl,
  draftId,
  ensureDraft,
  incomeConns,
  reloadDraft,
  youtubeConnected = false,
  categoryId,
  savedImages = [],
  onRemoveSaved,
  revenueConnected = false,
  youtubeWhere = "above",
}: {
  /** Where the Connect YouTube button is on this page ("above" in Add New Business). */
  youtubeWhere?: string;
  /** 28 Dec 2026 (owner): income is read from a connected account, so no uploads are needed. */
  revenueConnected?: boolean;
  /** 28 Dec 2026: income screenshots already saved with the draft. */
  savedImages?: { id: string; month: string | null; name: string }[];
  onRemoveSaved?: (id: string) => void;
  months: { key: string; label: string }[];
  monthFiles: Record<string, File[]>;
  setMonthFiles: (v: Record<string, File[]>) => void;
  otherFiles: File[];
  setOtherFiles: (v: File[]) => void;
  loomUrl: string;
  setLoomUrl: (v: string) => void;
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  incomeConns: SellerIncomeConn[];
  reloadDraft: () => void;
  youtubeConnected?: boolean;
  categoryId: string;
}) {
  const src = incomeSources(categoryId);
  const webConnect = src.connect.filter((c) => c !== "youtube");
  const NAME: Record<string, string> = (INCOME_PROVIDER_NAME as Record<string, string>);
  const webNames = webConnect.map((c) => NAME[c] ?? c).join(" or ");
  const savedFor = (key: string | null) => savedImages.filter((i) => i.month === key);
  const filled = months.filter((m) => (monthFiles[m.key]?.length ?? 0) + savedFor(m.key).length > 0).length;
  const option1Used = filled > 0 || otherFiles.length > 0 || savedImages.length > 0;
  const SavedRow = ({ img }: { img: { id: string; name: string } }) => (
    <span className="mt-1 flex items-center gap-1 text-brand-strong">
      <Check size={11} aria-hidden className="shrink-0" />
      <span className="truncate" title={`${img.name} (saved)`}>
        {img.name}
      </span>
      {onRemoveSaved && (
        <button type="button" aria-label={`Remove ${img.name}`} onClick={() => onRemoveSaved(img.id)} className="ml-auto shrink-0 text-ink-faint hover:text-danger">
          <Trash2 size={11} />
        </button>
      )}
    </span>
  );
  return (
    <div className="mt-6 border-t border-dashed border-rule-strong pt-5">
      <p className="text-xs font-bold uppercase tracking-[0.06em] text-brand-strong">2 · Verify the Revenue</p>
      {revenueConnected ? (
        <p className="mt-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-brand-strong">
          Connected: your income is read from your connected account every day and verified automatically. No images, Loom video or live call needed.
        </p>
      ) : (
        <p className="mt-1 text-xs text-ink-faint">Use one option or more. Each option has its own upload or button right under it.</p>
      )}

      <OptionBox n={1} title="Upload each month’s income image or document" active={option1Used}>
        {revenueConnected && (
          <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-brand-strong">
            Not needed: your income is read from your connected account and updated daily, so no images are required. You can still add some if you want.
          </p>
        )}
        <p className="mt-1 text-xs leading-5 text-ink-faint">
          Upload bank statements, payment processor dashboards, etc. (PDF, PNG, JPG). These images will be shown publicly on your listing so buyers can
          verify your revenue. {months.length ? `${filled} of ${months.length} months uploaded.` : ""}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {months.map((m) => {
            const files = monthFiles[m.key] ?? [];
            const saved = savedFor(m.key);
            return (
              <div key={m.key} className={`rounded-lg border p-2 text-[11px] ${files.length || saved.length ? "border-emerald-200 bg-emerald-50" : "border-dashed border-rule-strong bg-paper"}`}>
                <p className="text-xs font-semibold text-ink">{m.label}</p>
                {saved.map((img) => (
                  <SavedRow key={img.id} img={img} />
                ))}
                {files.map((f, i) => (
                  <span key={i} className="mt-1 flex items-center gap-1 text-brand-strong">
                    <Check size={11} aria-hidden className="shrink-0" />
                    <span className="truncate" title={f.name}>
                      {f.name}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setMonthFiles({ ...monthFiles, [m.key]: files.filter((_, idx) => idx !== i) })}
                      className="ml-auto shrink-0 text-ink-faint hover:text-danger"
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                ))}
                <label className="mt-1 flex cursor-pointer items-center gap-1 text-ink-soft hover:text-brand-strong">
                  <Upload size={11} aria-hidden /> {files.length || saved.length ? "Add more" : "Upload"}
                  <input
                    type="file"
                    multiple
                    accept={ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                      setMonthFiles({ ...monthFiles, [m.key]: [...files, ...Array.from(e.target.files ?? [])] });
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            );
          })}
        </div>
        <div className="mt-3 rounded-lg border border-rule bg-paper p-3">
          <p className="text-xs font-semibold text-ink">One file for several months (for example a yearly statement)</p>
          {savedFor(null).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {savedFor(null).map((img) => (
                <span key={img.id} className="flex max-w-full items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-brand-strong">
                  <span className="min-w-0 truncate" title={img.name}>{img.name}</span> <span className="shrink-0 text-ink-faint">(saved)</span>
                  {onRemoveSaved && (
                    <button type="button" aria-label={`Remove ${img.name}`} onClick={() => onRemoveSaved(img.id)} className="text-ink-faint hover:text-danger">
                      <Trash2 size={11} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
          {otherFiles.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {otherFiles.map((f, i) => (
                <span key={i} className="flex items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-2.5 py-1 text-xs text-ink-soft">
                  {f.name}
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setOtherFiles(otherFiles.filter((_, idx) => idx !== i))} className="text-ink-faint hover:text-danger">
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <label className="mt-2 flex w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed border-rule-strong px-3 py-1.5 text-xs text-ink-soft hover:border-brand-strong">
            <Upload size={13} aria-hidden /> Add to gallery
            <input
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                setOtherFiles([...otherFiles, ...Array.from(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </OptionBox>

      <OptionBox n={2} title="Connect your income source" tag={src.connect.length ? "Strongest" : undefined} active={youtubeConnected || incomeConns.some((c) => c.status === "active")}>
        {src.connect.includes("youtube") && (
          <p className="mt-1 flex items-center gap-2 text-[13px] leading-5 text-ink-soft">
            {youtubeConnected ? <Check size={14} aria-hidden className="shrink-0 text-brand-strong" /> : null}
            {youtubeConnected
              ? `YouTube is connected ${youtubeWhere}: revenue is read from YouTube when the channel is monetized and you allowed it.`
              : `Use Connect YouTube ${youtubeWhere}: it reads your channel's estimated revenue (monetized channels).`}
          </p>
        )}
        {webConnect.length > 0 && (
          <>
            <p className="mt-1 text-[13px] leading-5 text-ink-soft">
              For this kind of business you can connect {webNames} (read-only).
              {src.later.length ? ` ${src.later.join(", ")} can't be connected yet.` : ""}
            </p>
            <DraftGate draftId={draftId} ensureDraft={ensureDraft} label={`Connect ${webNames}`}>
              {(id) => <IncomeConnectSection listingId={id} conns={incomeConns} bare onChanged={reloadDraft} category={categoryId} />}
            </DraftGate>
          </>
        )}
        {src.connect.length === 0 && (
          <p className="mt-1 text-[13px] leading-5 text-ink-soft">
            {src.later.length ? `${src.later.join(", ")} can't be connected yet. ` : "This kind of income can't be connected yet. "}
            Use Option 1, 3 or 4 instead.
          </p>
        )}
      </OptionBox>

      <OptionBox n={3} title="Add a revenue Loom video" active={!!loomUrl.trim()}>
        <label className="mt-2 block text-sm font-semibold text-ink-soft" htmlFor="loom-video-url">
          Loom video walkthrough (optional)
        </label>
        <input
          id="loom-video-url"
          type="url"
          placeholder="https://www.loom.com/share/..."
          value={loomUrl}
          onChange={(e) => setLoomUrl(e.target.value)}
          className="mt-1.5 w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none"
        />
        <p className="mt-1.5 text-xs text-ink-faint">
          A short screen recording of your live income dashboard (Loom or similar) speeds up review - it&rsquo;s much harder to fake than a static
          screenshot. Shared with our review team only, not shown publicly.
        </p>
      </OptionBox>

      <OptionBox n={4} title="Live call">
        <p className="mt-1 text-xs text-ink-faint">Durqo books a short video call (about 15 minutes); you log in to where the money arrives on screen.</p>
        <DraftGate draftId={draftId} ensureDraft={ensureDraft} label="Ask for a live call">
          {(id) => <LiveCallRequest listingId={id} fixed="revenue" bare />}
        </DraftGate>
      </OptionBox>
    </div>
  );
}
