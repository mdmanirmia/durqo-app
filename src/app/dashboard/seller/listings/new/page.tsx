"use client";

import { cleanUrl } from "@/lib/format";
import { hasAgeInput, validateListing, NO_LOCATION_CATEGORIES, PRODUCT_CATEGORY, type ListingFieldKey } from "@/lib/listing-requirements";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useIncomeMonths } from "@/lib/income-months";
import { BarChart3, CheckCircle2, Eye, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";
import FeaturedTour from "@/components/listings/FeaturedTour";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { CATEGORIES, CATEGORY_MAP, QUICK_STAT_LABELS, QuickStatKey, INDUSTRY_ID_SPACE_CATEGORIES } from "@/lib/categories";
import { MONETIZATION_TYPES, SOCIAL_MEDIA_MONETIZATION_IDS, SAAS_MONETIZATION_IDS, AI_APPS_TOOLS_MONETIZATION_IDS, ANDROID_IOS_APPS_MONETIZATION_IDS, STARTUP_BUSINESS_MONETIZATION_IDS } from "@/lib/monetization-types";
import { BUSINESS_TYPES } from "@/lib/business-types";
import { AI_BUSINESS_TYPES } from "@/lib/ai-business-types";
import { STARTUP_BUSINESS_MODELS } from "@/lib/startup-business-models";
import { FUNDING_STAGES } from "@/lib/funding-stages";
import { WEBSITE_PLATFORMS, ECOMMERCE_PLATFORMS } from "@/lib/business-platforms";
import { ACCOUNT_TYPES } from "@/lib/account-types";
import { NICHES } from "@/lib/niches";
import { slugify, nextSlugAttempt, POSTGRES_UNIQUE_VIOLATION } from "@/lib/slug";
import AssetListEditor, { type AssetRow } from "@/components/listings/AssetListEditor";
import QaListEditor, { type QaRow } from "@/components/listings/QaListEditor";
import { INDUSTRIES } from "@/lib/industries";
import { APP_NICHES } from "@/lib/app-niches";
import { APP_PLATFORMS } from "@/lib/app-platforms";
import { createClient } from "@/lib/supabase/client";
import { confirmListingAssets } from "@/lib/actions/listing-assets";
import { notifyListingSubmitted } from "@/lib/actions/listing-notifications";
import { QUICK_STAT_COLUMNS } from "@/lib/data/map-listing";
import { parseDurationToSeconds } from "@/lib/format";
import BadgeRuleBox from "@/components/listings/form/BadgeRuleBox";
import GaConnectInForm, { type GaFormTotals } from "@/components/listings/form/GaConnectInForm";
import GscConnectInForm from "@/components/listings/form/GscConnectInForm";
import RevenueVerifyOptions from "@/components/listings/form/RevenueVerifyOptions";
import OwnershipOptions from "@/components/listings/form/OwnershipOptions";
import YouTubeConnectInForm, { type YtFormState } from "@/components/listings/form/YouTubeConnectInForm";
import NewsletterStats from "@/components/listings/form/NewsletterStats";
import { publicChannelUrl } from "@/lib/youtube-connect";
import type { SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import type { SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";
import { createFormDraft, deleteDraftImage, findMyFormDraft, type DraftImage, getFormDraftState, fillFormDraftForPreview, revertFormDraft, rollbackNewListing, restoreMyConnectedData, saveFormDraftState, submitFormDraft, updateFormDraftBasics } from "@/app/dashboard/seller/listings/form-draft-actions";
import { formatDuration } from "@/lib/form-draft";
import { trackListingSubmitted, trackListingStarted } from "@/lib/analytics";
import { sanitizeFileName } from "@/lib/sanitize-filename";
import { OverviewEditor } from "@/components/listings/OverviewEditor";

// How long the post-submit "Connect Google Analytics now?" screen waits
// before auto-redirecting to the seller dashboard on its own (see the
// createdListingId screen below) — long enough to read the two options,
// short enough that a seller who ignores it still lands on the dashboard.
const GA_SCREEN_AUTOREDIRECT_SECONDS = 12;

// Which quick-stat columns are text/date vs numeric, so form values get
// converted to the right type before hitting Postgres. "business_type"
// (E-commerce only) is a comma-separated string of ids built by the
// checkbox grid below, not a single typed value — it belongs here, not in
// the numeric branch, for the same reason "location" does.
const TEXT_QUICK_STAT_KEYS = new Set<QuickStatKey>(["location", "domain_age", "domain_registrar", "business_type", "account_type", "platform", "funding_stage"]);
const DATE_QUICK_STAT_KEYS = new Set<QuickStatKey>(["domain_expires"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Every category's Quick Statistics (income, traffic, authority score,
// follower counts, income multiple, etc.) are computed automatically after
// publish from data collected elsewhere on this form — see
// computeAutoQuickStats() in map-listing.ts — so sellers are never asked to
// type them in directly here. "Domains" is the one exception: its three
// stats (domain age/expiry/registrar) are facts about the domain itself
// with no other data collected anywhere on this form, so it keeps a plain
// manual Quick Statistics section, same as before this change.
const NO_AUTO_QUICK_STAT_CATEGORY = "domains";

// Public bucket sellers' verification screenshots are uploaded to — buyers
// can view these directly (see the "View Images" lightbox on listing pages),
// so this must be a public bucket, not a private/signed-URL one.
const STORAGE_BUCKET = "listing-proofs";

// 28 Dec 2026 (owner): sections were hard to tell apart (the cards had the
// same colour as the page). Each section is now a white card on the grey page,
// with a numbered header (01, 02, ...) and a divider above its fields.
function Section({ title, hint, children, invalid }: { title: React.ReactNode; hint?: string; children: React.ReactNode; invalid?: boolean }) {
  // Nov 4, 2026: `invalid` outlines a required section the seller left
  // empty (see validateListing in src/lib/listing-requirements.ts).
  return (
    <section
      data-invalid={invalid || undefined}
      className={`form-sec overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-18px_rgba(15,23,42,0.28)] [counter-increment:formsec] ${
        invalid ? "!border-danger ring-1 ring-danger" : ""
      }`}
    >
      <div className={`form-sec-head flex items-start gap-4 border-b px-5 py-4 sm:px-6 ${invalid ? "!border-danger/30 !bg-danger/10" : ""}`}>
        <span
          aria-hidden
          className={`form-sec-num grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-[13px] font-bold tabular-nums before:content-[counter(formsec,decimal-leading-zero)] ${
            invalid ? "!border-danger !text-danger" : ""
          }`}
        />
        <div className="min-w-0 pt-0.5">
          <h2 className={`flex flex-wrap items-center gap-2 text-lg font-bold leading-7 ${invalid ? "text-danger" : "text-ink"}`}>{title}</h2>
          {hint && <p className="mt-0.5 text-sm leading-6 text-ink-soft">{hint}</p>}
        </div>
      </div>
      <div className="form-sec-body space-y-6 px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

function Field({ label, children, className, invalid }: { label: string; children: React.ReactNode; className?: string; invalid?: boolean }) {
  return (
    <div
      data-invalid={invalid || undefined}
      className={`flex flex-col gap-1.5 ${invalid ? "[&_input]:border-danger [&_input]:bg-danger/5 [&_textarea]:border-danger" : ""} ${className ?? ""}`}
    >
      <label className={`text-sm font-semibold ${invalid ? "text-danger" : "text-ink-soft"}`}>{label}</label>
      {children}
    </div>
  );
}

const inputCls = "rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";

// Sep 19, 2026 seller request: Social Media Accounts rows gained a third
// field — a link to the platform page itself — shown on the published
// listing next to the platform name.
function SocialStatRows({
  rows,
  setRows,
}: {
  rows: { name: string; value: string; url: string }[];
  setRows: (rows: { name: string; value: string; url: string }[]) => void;
}) {
  function update(i: number, key: "name" | "value" | "url", v: string) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r)));
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-md border border-rule-strong p-2.5 sm:flex-row sm:items-center sm:border-none sm:p-0">
          <div className="flex gap-2">
            <input placeholder="Platform (e.g. Instagram)" value={r.name} onChange={(e) => update(i, "name", e.target.value)} className={`${inputCls} flex-grow sm:w-40 sm:flex-none`} />
            <input placeholder="Followers" value={r.value} onChange={(e) => update(i, "value", e.target.value)} className={`${inputCls} w-28 shrink-0`} />
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Account link (optional, e.g. https://instagram.com/yourpage)"
              value={r.url}
              onChange={(e) => update(i, "url", e.target.value)}
              className={`${inputCls} flex-grow`}
            />
            <button type="button" onClick={() => setRows(rows.filter((_, idx) => idx !== i))} className="grid w-9 shrink-0 place-items-center rounded-md border border-rule-strong text-ink-faint hover:border-danger hover:text-danger">
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => setRows([...rows, { name: "", value: "", url: "" }])} className="flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-strong">
        <Plus size={14} /> Add row
      </button>
    </div>
  );
}

// Mirrors the "___ Images" gallery fields on the live durqo.com listing form —
// one small dedicated upload gallery per data type, placed right under that
// type's numbers, instead of one generic multi-purpose upload list.
function ImageGallery({
  label,
  hint,
  files,
  setFiles,
  saved = [],
  onRemoveSaved,
}: {
  label: string;
  hint?: string;
  files: File[];
  setFiles: (files: File[]) => void;
  /** 28 Dec 2026: screenshots already saved with the draft (in the preview). */
  saved?: DraftImage[];
  onRemoveSaved?: (id: string) => void;
}) {
  return (
    <div className="mt-5 rounded-xl border border-rule bg-paper-raised p-4">
      <h5 className="text-sm font-semibold text-ink">{label}</h5>
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}

      {saved.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {saved.map((img) => (
            <span key={img.id} className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs text-brand-strong">
              <CheckCircle2 size={11} aria-hidden /> {img.name} <span className="text-ink-faint">(saved)</span>
              {onRemoveSaved && (
                <button type="button" aria-label={`Remove ${img.name}`} onClick={() => onRemoveSaved(img.id)} className="text-ink-faint hover:text-danger">
                  <Trash2 size={11} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3 py-1 text-xs text-ink-soft">
              {f.name}
              <button type="button" onClick={() => setFiles(files.filter((_, idx) => idx !== i))} className="text-ink-faint hover:text-danger">
                <Trash2 size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed border-rule-strong px-3 py-2 text-sm text-ink-soft hover:border-brand-strong">
        <Upload size={14} className="shrink-0 text-ink-faint" />
        Add to gallery
        <input
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg"
          className="hidden"
          onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])}
        />
      </label>
    </div>
  );
}

// Uploads one gallery's files and records them (month: Proof of Revenue Option 1, 28 Dec 2026).
async function uploadGallery(supabase: NonNullable<ReturnType<typeof createClient>>, sellerId: string, listingId: string, files: File[], kind: string, month?: string) {
  for (const file of files) {
    // 2026-09-19 fix: sanitize the original filename before it becomes
    // part of the public Storage URL — see sanitize-filename.ts for why an
    // un-sanitized name (e.g. a screenshot named "Report #2.png") made
    // these images visible or not depending entirely on what the seller
    // happened to name the file.
    const path = `${sellerId}/${listingId}/${kind}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error: upErr } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file);
    if (upErr) throw new Error(`${kind} image upload failed: ${upErr.message}`);
    const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    const { error: imgErr } = await supabase.from("listing_images").insert({ listing_id: listingId, url: pub.publicUrl, kind, ...(month ? { month } : {}) });
    if (imgErr) throw new Error(`Saving ${kind} image record failed: ${imgErr.message}`);
  }
}
export default function AddNewBusinessPage() {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState("websites");
  const category = CATEGORY_MAP[categoryId];

  const [title, setTitle] = useState("");
  const [businessUrl, setBusinessUrl] = useState("");
  const [location, setLocation] = useState("");
  const [price, setPrice] = useState("");
  const [discountedPrice, setDiscountedPrice] = useState("");
  const [overview, setOverview] = useState("");
  const [saleIncludesSupport, setSaleIncludesSupport] = useState("");
  // Asset Transfer System v2's structured asset list (migration 036) — see
  // AssetListEditor.tsx. This IS "Assets included" now (2026-09-12) — there
  // is no separate free-text box for it anymore; the public listing page's
  // sale_includes_assets column is derived from these rows' names at
  // submit time (see assetsSummaryText below). Confirmed instantly on
  // submit if at least one row is named, via confirmListingAssets() right
  // after the listing and its asset rows are inserted below — no separate
  // step.
  const [assetRows, setAssetRows] = useState<AssetRow[]>([]);
  // Seller-authored Questions & Answers (2026-09-13) — see QaListEditor.tsx
  // for the full history; applies to every category, unlike the
  // YouTube-only Copyright Notes / Top Performing Videos below.
  const [faqRows, setFaqRows] = useState<QaRow[]>([]);

  const [quickStats, setQuickStats] = useState<Record<string, string>>({});
  const [niches, setNiches] = useState<string[]>([]);
  const [monthlyIncome, setMonthlyIncome] = useState<string[]>(Array(12).fill(""));
  // Proof of Income window: always the last 12 completed months, computed in
  // the browser (this page is statically prerendered, so a module-level list
  // would freeze at build time). null only for the first hydration pass.
  const incomeMonths = useIncomeMonths();
  const MONTHS = incomeMonths?.map((m) => m.label) ?? [];
  const MONTH_KEYS = incomeMonths?.map((m) => m.key) ?? [];
  const [loomVideoUrl, setLoomVideoUrl] = useState("");
  const [expenses, setExpenses] = useState([{ label: "", amount: "" }]);
  const [monetization, setMonetization] = useState<string[]>([]);

  const [gaAccessConfirmed, setGaAccessConfirmed] = useState(false);
  const [gscAccessConfirmed, setGscAccessConfirmed] = useState(false);
  // Websites/E-commerce only (Sep 19, 2026) — see src/lib/business-platforms.ts.
  const [businessPlatform, setBusinessPlatform] = useState("");
  const [gaTotalUsers, setGaTotalUsers] = useState("");
  const [gaNewUsers, setGaNewUsers] = useState("");
  const [gaPageViews, setGaPageViews] = useState("");
  const [gaEngagementTime, setGaEngagementTime] = useState("");

  const [gscClicks, setGscClicks] = useState("");
  const [gscImpressions, setGscImpressions] = useState("");
  const [gscIndexed, setGscIndexed] = useState("");
  const [gscNonIndexed, setGscNonIndexed] = useState("");
  const [gscCtr, setGscCtr] = useState("");

  const [semrush, setSemrush] = useState({ authority: "", traffic: "", keywords: "", top10: "", backlinks: "" });
  const [ahrefs, setAhrefs] = useState({ dr: "", ur: "", refDomains: "", keywords: "", backlinks: "" });

  const [socialStats, setSocialStats] = useState([{ name: "", value: "", url: "" }]);

  // YouTube Channels category only (Design & Development New.pdf, Sep 4
  // 2026) — Copyright Notes (free text + proof screenshots) and up to 5
  // Top Performing Videos.
  const [copyrightNotes, setCopyrightNotes] = useState("");
  const [copyrightImages, setCopyrightImages] = useState<File[]>([]);
  const [topVideos, setTopVideos] = useState(
    Array.from({ length: 5 }, () => ({ title: "", videoUrl: "", views: "", likes: "", duration: "", publishedOn: "" }))
  );
  // Per-row auto-fill status for the Video URL → /api/youtube/video-info
  // lookup below (Sep 4, 2026 follow-up): "loading" while fetching,
  // "done"/"error" after, so each row can show its own inline status
  // without a page-wide spinner.
  const [videoLookup, setVideoLookup] = useState<Record<number, "loading" | "done" | "error">>({});

  // YouTube Channel Overview (Sep 4 2026 follow-up): auto-fills the 4
  // Channel Statistics fields above from the Channel URL, and separately
  // stashes the extra fields the public overview panel needs (identity +
  // the 3 "recent" stats) that don't have a manual form field of their own.
  const [channelOverview, setChannelOverview] = useState<{
    channelTitle: string;
    channelHandle: string | null;
    channelAvatarUrl: string | null;
    channelCreatedOn: string | null;
    avgViewsPerVideo: number | null;
    recentAvgViews: number | null;
    recentAvgLikes: number | null;
    engagementRatePercent: number | null;
  } | null>(null);
  const [channelLookup, setChannelLookup] = useState<"loading" | "done" | "error" | null>(null);

  async function fetchChannelInfo(url: string) {
    if (!url.trim() || categoryId !== "youtube-channels") return;
    setChannelLookup("loading");
    try {
      const res = await fetch(`/api/youtube/channel-info?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error("lookup failed");
      const info = await res.json();
      setQuickStats((prev) => ({
        ...prev,
        ...(info.subscribers !== null && info.subscribers !== undefined ? { subscribers: String(info.subscribers) } : {}),
        ...(info.totalViews !== null && info.totalViews !== undefined ? { total_views: String(info.totalViews) } : {}),
        ...(info.totalVideos !== null && info.totalVideos !== undefined ? { total_videos: String(info.totalVideos) } : {}),
        ...(info.channelAgeYears !== null && info.channelAgeYears !== undefined ? { channel_age: String(info.channelAgeYears) } : {}),
      }));
      setChannelOverview({
        channelTitle: info.channelTitle || "",
        channelHandle: info.channelHandle ?? null,
        channelAvatarUrl: info.channelAvatarUrl ?? null,
        channelCreatedOn: info.channelCreatedOn || null,
        avgViewsPerVideo: info.avgViewsPerVideo ?? null,
        recentAvgViews: info.recentAvgViews ?? null,
        recentAvgLikes: info.recentAvgLikes ?? null,
        engagementRatePercent: info.engagementRatePercent ?? null,
      });
      setChannelLookup("done");
    } catch {
      setChannelLookup("error");
    }
  }

  async function fetchVideoInfo(i: number, url: string) {
    if (!url.trim()) return;
    setVideoLookup((prev) => ({ ...prev, [i]: "loading" }));
    try {
      const res = await fetch(`/api/youtube/video-info?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error("lookup failed");
      const info = await res.json();
      setTopVideos((prev) =>
        prev.map((row, idx) =>
          idx === i
            ? {
                ...row,
                title: info.title || row.title,
                views: info.views !== null && info.views !== undefined ? String(info.views) : row.views,
                likes: info.likes !== null && info.likes !== undefined ? String(info.likes) : row.likes,
                duration: info.duration || row.duration,
                publishedOn: info.publishedOn || row.publishedOn,
              }
            : row
        )
      );
      setVideoLookup((prev) => ({ ...prev, [i]: "done" }));
    } catch {
      setVideoLookup((prev) => ({ ...prev, [i]: "error" }));
    }
  }

  const [incomeImages, setIncomeImages] = useState<File[]>([]);
  const [gaImages, setGaImages] = useState<File[]>([]);
  const [gscImages, setGscImages] = useState<File[]>([]);
  const [semrushImages, setSemrushImages] = useState<File[]>([]);
  const [ahrefsImages, setAhrefsImages] = useState<File[]>([]);

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  // Dec 21, 2026: "Feature this listing on the homepage" ($5 / 7 days).
  // Nothing is charged here; the approval email leads with the payment link.
  const [featuredRequested, setFeaturedRequested] = useState(false);
  // Set once the listing insert below succeeds, for categories that carry
  // Google Analytics data — swaps the form for a one-time "connect GA live
  // now?" screen instead of redirecting straight to the dashboard, since
  // OAuth connect needs a real listing id that only exists post-insert.
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);

  // 28 Dec 2026 (owner: "form er vitorei rakha"): connecting Google
  // Analytics or an income source, uploading ownership documents, a Loom
  // recording or asking for a live call happen inside this form. They need
  // a listing id, so a private draft is saved the first time one is used
  // (form-draft-actions.ts); Create Business then fills in that draft.
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftDocs, setDraftDocs] = useState<SellerOwnershipDoc[]>([]);
  const [draftIncomeConns, setDraftIncomeConns] = useState<SellerIncomeConn[]>([]);
  const [gaConnectedInForm, setGaConnectedInForm] = useState(false);
  // 28 Dec 2026: Search Console connected inside the form (numbers read from Google).
  const [gscConnectedInForm, setGscConnectedInForm] = useState(false);
  // Proof of Revenue Option 1: one slot per month (listing_images.month).
  const [incomeMonthFiles, setIncomeMonthFiles] = useState<Record<string, File[]>>({});

  const [pendingIncome, setPendingIncome] = useState<Record<string, string> | null>(null);
  // 28 Dec 2026 (owner): screenshots saved with the draft (shown in the preview).
  const [savedImgs, setSavedImgs] = useState<DraftImage[]>([]);
  const reloadDraft = useCallback(() => {
    if (!draftId) return;
    void getFormDraftState(draftId).then((r) => {
      if (!r.ok) return;
      setDraftDocs(r.docs);
      setDraftIncomeConns(r.incomeConns);
      setSavedImgs(r.images);
      // 28 Dec 2026 (owner): income read from a connected account fills
      // Proof of Revenue (US dollars; months the account reports nothing for are $0).
      if (Object.keys(r.connectedIncome).length) setPendingIncome(Object.fromEntries(Object.keys(r.connectedIncome).map((m) => [`${m}-01`, String(r.connectedIncome[m])])));
    });
  }, [draftId]);
  const savedOf = (kind: string) => savedImgs.filter((i) => i.kind === kind);
  const removeSaved = (id: string) => {
    if (!draftId) return;
    setSavedImgs((prev) => prev.filter((i) => i.id !== id));
    void deleteDraftImage(draftId, id);
  };

  useEffect(() => {
    reloadDraft();
  }, [reloadDraft]);

  // 28 Dec 2026 (owner): Save Draft. Everything typed is kept on the private
  // draft (form_state) and filled back in when the seller comes back. Picked
  // screenshot files are not kept (they upload on Create Business); documents
  // and connections made inside the cards are already saved on the draft.
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftMsg, setDraftMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Monthly revenue is saved by month (2026-11 etc.), so it lands in the right
  // row even if the 12-month window has moved on since.

  function snapshotForm(): Record<string, unknown> {
    const income: Record<string, string> = {};
    MONTH_KEYS.forEach((k, i) => {
      if (monthlyIncome[i]) income[k] = monthlyIncome[i];
    });
    return {
      v: 1,
      categoryId, title, businessUrl, location, price, discountedPrice, overview, saleIncludesSupport,
      assetRows, faqRows, quickStats, niches, income, loomVideoUrl, expenses, monetization,
      gaAccessConfirmed, gscAccessConfirmed, businessPlatform,
      gaTotalUsers, gaNewUsers, gaPageViews, gaEngagementTime,
      gscClicks, gscImpressions, gscIndexed, gscNonIndexed, gscCtr,
      semrush, ahrefs, socialStats, copyrightNotes, topVideos, channelOverview, featuredRequested,
    };
  }

  function restoreFormState(st: Record<string, unknown>) {
    const str = (k: string) => (typeof st[k] === "string" ? (st[k] as string) : undefined);
    const arr = <T,>(k: string) => (Array.isArray(st[k]) ? (st[k] as T[]) : undefined);
    const obj = <T,>(k: string) => (st[k] && typeof st[k] === "object" && !Array.isArray(st[k]) ? (st[k] as T) : undefined);
    const bool = (k: string) => (typeof st[k] === "boolean" ? (st[k] as boolean) : undefined);
    const c = str("categoryId");
    if (c && CATEGORY_MAP[c]) setCategoryId(c);
    const setters: [string, (v: string) => void][] = [
      ["title", setTitle], ["businessUrl", setBusinessUrl], ["location", setLocation], ["price", setPrice],
      ["discountedPrice", setDiscountedPrice], ["overview", setOverview], ["saleIncludesSupport", setSaleIncludesSupport],
      ["loomVideoUrl", setLoomVideoUrl], ["businessPlatform", setBusinessPlatform],
      ["gaTotalUsers", setGaTotalUsers], ["gaNewUsers", setGaNewUsers], ["gaPageViews", setGaPageViews], ["gaEngagementTime", setGaEngagementTime],
      ["gscClicks", setGscClicks], ["gscImpressions", setGscImpressions], ["gscIndexed", setGscIndexed], ["gscNonIndexed", setGscNonIndexed], ["gscCtr", setGscCtr],
      ["copyrightNotes", setCopyrightNotes],
    ];
    for (const [k, set] of setters) {
      const v = str(k);
      if (v !== undefined) set(v);
    }
    const a1 = arr<AssetRow>("assetRows"); if (a1) setAssetRows(a1);
    const a2 = arr<QaRow>("faqRows"); if (a2) setFaqRows(a2);
    const a3 = arr<string>("niches"); if (a3) setNiches(a3);
    const a4 = arr<{ label: string; amount: string }>("expenses"); if (a4?.length) setExpenses(a4);
    const a5 = arr<string>("monetization"); if (a5) setMonetization(a5);
    const a6 = arr<{ name: string; value: string; url: string }>("socialStats"); if (a6?.length) setSocialStats(a6);
    const a7 = arr<{ title: string; videoUrl: string; views: string; likes: string; duration: string; publishedOn: string }>("topVideos");
    if (a7?.length === 5) setTopVideos(a7);
    const o1 = obj<Record<string, string>>("quickStats"); if (o1) setQuickStats(o1);
    const o2 = obj<typeof semrush>("semrush"); if (o2) setSemrush(o2);
    const o3 = obj<typeof ahrefs>("ahrefs"); if (o3) setAhrefs(o3);
    const o4 = obj<NonNullable<typeof channelOverview>>("channelOverview"); if (o4) setChannelOverview(o4);
    const o5 = obj<Record<string, string>>("income"); if (o5) setPendingIncome(o5);
    const b1 = bool("gaAccessConfirmed"); if (b1 !== undefined) setGaAccessConfirmed(b1);
    const b2 = bool("gscAccessConfirmed"); if (b2 !== undefined) setGscAccessConfirmed(b2);
    const b3 = bool("featuredRequested"); if (b3 !== undefined) setFeaturedRequested(b3);
  }

  // The empty form, so "Start a new listing instead" clears what a saved draft filled in.
  const blankForm = useRef<Record<string, unknown> | null>(null);
  if (blankForm.current === null) blankForm.current = snapshotForm();

  const monthKeysJoined = MONTH_KEYS.join(",");
  useEffect(() => {
    if (!pendingIncome || !monthKeysJoined) return;
    const keys = monthKeysJoined.split(",");
    const t = setTimeout(() => {
      setMonthlyIncome((prev) => prev.map((v, i) => pendingIncome[keys[i]] ?? v));
      setPendingIncome(null);
    }, 0);
    return () => clearTimeout(t);
  }, [pendingIncome, monthKeysJoined]);

  // Saves everything typed (form_state) and fills the draft's own rows, so the
  // draft can be previewed exactly as buyers would see it.
  async function saveDraftAll(): Promise<{ ok: true; id: string; slug: string | null } | { ok: false; error: string }> {
    const id = await ensureDraft();
    if (!id) return { ok: false, error: "Type the business title at the top first." };
    const r = await saveFormDraftState(id, snapshotForm());
    if (!r.ok) return { ok: false, error: r.error };
    setDraftSavedAt(r.savedAt);
    let slug: string | null = null;
    const supabase = createClient();
    try {
      const f = await fillFormDraftForPreview(id, buildListingFields());
      if (f.ok && supabase) {
        await writeChildRows(supabase, id, false);
        await restoreMyConnectedData(id).catch(() => null);
        slug = f.slug;
        // 28 Dec 2026 (owner): picked screenshots are saved with the draft now,
        // so they show in the preview and stay when the seller comes back.
        const { data: u } = await supabase.auth.getUser();
        if (u.user) {
          const uid = u.user.id;
          await uploadGallery(supabase, uid, id, incomeImages, "proof_of_income");
          for (const [month, files] of Object.entries(incomeMonthFiles)) {
            if (files.length) await uploadGallery(supabase, uid, id, files, "proof_of_income", month);
          }
          await uploadGallery(supabase, uid, id, gaImages, "google_analytics");
          await uploadGallery(supabase, uid, id, gscImages, "search_console");
          await uploadGallery(supabase, uid, id, semrushImages, "semrush");
          await uploadGallery(supabase, uid, id, ahrefsImages, "ahrefs");
          await uploadGallery(supabase, uid, id, copyrightImages, "copyright_notes");
          setIncomeImages([]);
          setIncomeMonthFiles({});
          setGaImages([]);
          setGscImages([]);
          setSemrushImages([]);
          setAhrefsImages([]);
          setCopyrightImages([]);
          const st = await getFormDraftState(id);
          if (st.ok) setSavedImgs(st.images);
        }
      }
    } catch {
      slug = null; // the typed values are saved anyway; only the preview couldn't be built
    }
    return { ok: true, id, slug };
  }

  async function handleSaveDraft() {
    setDraftMsg(null);
    setSavingDraft(true);
    try {
      const r = await saveDraftAll();
      setDraftMsg(r.ok ? { ok: true, text: "Draft saved. Come back to Add New Business or My Listings any time to continue." } : { ok: false, text: r.error });
    } finally {
      setSavingDraft(false);
    }
  }

  // 28 Dec 2026 (owner): Preview while listing. Saves the draft, then opens the
  // listing page as buyers will see it (only the seller can open it).
  async function handlePreview() {
    setDraftMsg(null);
    // Open the tab inside the click so the browser doesn't block it.
    const w = window.open("about:blank", "_blank");
    setSavingDraft(true);
    try {
      const r = await saveDraftAll();
      if (!r.ok || !r.slug) {
        w?.close();
        setDraftMsg({ ok: false, text: r.ok ? "Your draft is saved, but the preview couldn't be built. Check the numbers you typed and try again." : r.error });
        return;
      }
      const url = `/listing/${r.slug}`;
      if (w) w.location.href = url;
      else window.open(url, "_blank");
      setDraftMsg({ ok: true, text: "Draft saved. The preview opened in a new tab." });
    } finally {
      setSavingDraft(false);
    }
  }

  // Reopening Add New Business continues the newest saved draft (its
  // connections and uploads are kept); "Start a new listing" leaves it.
  const [resumedDraftTitle, setResumedDraftTitle] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    const wanted = new URLSearchParams(window.location.search).get("draft") ?? undefined;
    void findMyFormDraft(wanted).then((d) => {
      if (off || !d) return;
      setDraftId(d.id);
      setResumedDraftTitle(d.title || "your business");
      setTitle((t) => t || d.title);
      setBusinessUrl((u) => u || d.businessUrl);
      if (CATEGORY_MAP[d.categoryId]) setCategoryId(d.categoryId);
      if (d.formState) restoreFormState(d.formState);
      if (d.savedAt) setDraftSavedAt(d.savedAt);
    });
    return () => {
      off = true;
    };
  }, []);

  async function ensureDraft(): Promise<string | null> {
    if (draftId) return draftId;
    setError(null);
    if (!title.trim()) {
      setError("Type the business title at the top first, then try again.");
      document.querySelector("[data-title-field]")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return null;
    }
    const r = await createFormDraft({ categoryId, title, businessUrl: businessUrl ? cleanUrl(businessUrl) : "" });
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    setDraftId(r.id);
    return r.id;
  }

  // Keep the draft's title, URL and category in step with the form.
  useEffect(() => {
    if (!draftId) return;
    const t = setTimeout(() => {
      void updateFormDraftBasics(draftId, { categoryId, title, businessUrl: businessUrl ? cleanUrl(businessUrl) : "" });
    }, 800);
    return () => clearTimeout(t);
  }, [draftId, categoryId, title, businessUrl]);

  // 28 Dec 2026: YouTube channel connected inside the form. Its monthly
  // estimated revenue (when the seller allowed it) fills Proof of Revenue.
  const [ytConnected, setYtConnected] = useState(false);
  const [ytRevenueRead, setYtRevenueRead] = useState(false);
  // 28 Dec 2026 (owner): numbers a connection fills are locked in the form.
  const incomeLockedInForm = ytRevenueRead || draftIncomeConns.some((c) => c.status === "active");
  const onYtState = useCallback((st: YtFormState, monthValues: (string | null)[]) => {
    setYtConnected(!!st.connected && st.status !== "error");
    setYtRevenueRead(!!st.connected && !!st.totals?.revenueByMonth);
    if (monthValues.some((v) => v !== null)) setMonthlyIncome((prev) => prev.map((v, i) => monthValues[i] ?? v));
    // Channel statistics from the connection itself (works even when the
    // Channel URL lookup can't), and a Studio link becomes the public link.
    const ch = st.totals?.channel;
    if (st.connected && ch) {
      const age = ch.publishedOn ? Math.max(0, Math.floor((Date.now() - new Date(ch.publishedOn).getTime()) / (365.25 * 86400000))) : null;
      setQuickStats((prev) => ({
        ...prev,
        ...(ch.subscribers != null ? { subscribers: String(ch.subscribers) } : {}),
        ...(ch.totalViews != null ? { total_views: String(ch.totalViews) } : {}),
        ...(ch.totalVideos != null ? { total_videos: String(ch.totalVideos) } : {}),
        ...(age !== null ? { channel_age: String(age) } : {}),
      }));
      setChannelOverview((prev) =>
        prev ?? {
          channelTitle: ch.title,
          channelHandle: ch.handle,
          channelAvatarUrl: ch.avatarUrl ?? null,
          channelCreatedOn: ch.publishedOn ?? null,
          avgViewsPerVideo: ch.totalViews != null && ch.totalVideos ? Math.round(ch.totalViews / ch.totalVideos) : null,
          recentAvgViews: null,
          recentAvgLikes: null,
          engagementRatePercent: null,
        }
      );
      setChannelLookup("done");
      setBusinessUrl((u) => (!u.trim() || /studio\.youtube\.com/i.test(u) ? publicChannelUrl(ch) : u));
    }
    // Top Performing Videos: filled from the connected channel (locked while connected; owner, 28 Dec 2026).
    const top = st.totals?.topVideos ?? [];
    if (top.length) {
      setTopVideos((prev) =>
        prev.map((row, i) =>
          !top[i]
            ? row
            : {
                title: top[i].title,
                videoUrl: top[i].videoUrl,
                views: top[i].views !== null ? String(top[i].views) : "",
                likes: top[i].likes !== null ? String(top[i].likes) : "",
                duration: top[i].duration,
                publishedOn: top[i].publishedOn,
              }
        )
      );
    }
  }, []);

  const onGaTotals = useCallback((t: GaFormTotals) => {
    if (t.totalUsers) setGaTotalUsers(String(t.totalUsers));
    if (t.newUsers) setGaNewUsers(String(t.newUsers));
    if (t.pageViews) setGaPageViews(String(t.pageViews));
    if (t.avgEngagementSeconds) setGaEngagementTime(formatDuration(t.avgEngagementSeconds));
  }, []);
  const onGscTotals = useCallback((t: { clicks: number; impressions: number; ctr: number | null; indexed?: number; notIndexed?: number }) => {
    setGscClicks(String(t.clicks));
    setGscImpressions(String(t.impressions));
    if (t.ctr !== null) setGscCtr(String(t.ctr));
    // 28 Dec 2026: read from Google (pages in the site's sitemaps, checked about weekly).
    if (t.indexed !== undefined) setGscIndexed(String(t.indexed));
    if (t.notIndexed !== undefined) setGscNonIndexed(String(t.notIndexed));
  }, []);
  const [error, setError] = useState<string | null>(null);

  // Sep 27, 2026: fires once per mount of this page, marking the "Listing
  // Started" step of the seller-acquisition funnel (see
  // claude/bangladesh-seller-acquisition-page-and-ad-copy-addendum.md) —
  // regardless of what a seller landed here from, since this is genuinely
  // the moment a listing gets started. Deliberately not deduped against
  // repeat visits the way trackPurchase()'s localStorage guard is: a seller
  // who abandons and comes back to start a fresh listing later has, in fact,
  // started again.
  useEffect(() => {
    trackListingStarted();
  }, []);
  // Sep 19, 2026 ("listing dashboard e niye jabe" — should land on the
  // dashboard after creating a listing): this GA-connect screen used to
  // require a manual "Skip, do it later" click to ever reach the seller
  // dashboard, unlike the non-SEO submit path a few lines down which
  // redirects itself. Auto-redirect here too, on a visible countdown long
  // enough to read the screen and decide, without removing the option to
  // connect GA immediately or skip right away.
  const [gaScreenSecondsLeft, setGaScreenSecondsLeft] = useState(GA_SCREEN_AUTOREDIRECT_SECONDS);

  useEffect(() => {
    if (!createdListingId) return;
    if (gaScreenSecondsLeft <= 0) {
      router.push("/dashboard/seller");
      return;
    }
    const timer = setTimeout(() => setGaScreenSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [createdListingId, gaScreenSecondsLeft, router]);

  function handleCategoryChange(id: string) {
    setCategoryId(id);
    setQuickStats({});
    // Websites and E-commerce have different (though partly overlapping)
    // Platform option lists — always reset on any category change so a
    // value picked under one never silently carries over as a mismatched
    // option under the other (or under a category with no Platform field
    // at all).
    setBusinessPlatform("");
    // SaaS has its own "Industry" option list (src/lib/industries.ts)
    // rather than the shared NICHES list every other category draws from
    // (Design & Development New 1.pdf, Sep 5, 2026) — the two id spaces
    // don't overlap, so a niches/industries selection made under one has to
    // be cleared when crossing into or out of SaaS, or it'd carry over ids
    // the new list (and INDUSTRY_MAP/NICHE_MAP) can't resolve. Every other
    // category-to-category switch still shares one id space, so the
    // selection is intentionally preserved there. (AI Apps & Tools forces
    // niches to [] unconditionally at submit time instead — see the insert
    // payload below — since it has no Niche/Industry section at all.)
    // Android & iOS Apps has its own curated Niche list too (src/lib/app-
    // niches.ts) — same id-space-mismatch reasoning applies when crossing
    // into or out of it.
    if (INDUSTRY_ID_SPACE_CATEGORIES.has(id) !== INDUSTRY_ID_SPACE_CATEGORIES.has(categoryId) || (id === "apps-tools") !== (categoryId === "apps-tools"))
      setNiches([]);
    setCopyrightNotes("");
    setCopyrightImages([]);
    setTopVideos(Array.from({ length: 5 }, () => ({ title: "", videoUrl: "", views: "", likes: "", duration: "", publishedOn: "" })));
    setChannelOverview(null);
    setChannelLookup(null);
  }



  // Nov 4, 2026: every required field, checked on each render so the red
  // outlines clear as soon as the seller fills a field in (they only show
  // after the first submit attempt).
  const [showErrors, setShowErrors] = useState(false);
  const ageLabel = categoryId === "domains" ? "Domain Age" : categoryId === "websites" ? "Website Age (years)" : categoryId === "social-media-accounts" ? "Account Age (years)" : categoryId === "apps-tools" ? "App Age (years)" : categoryId === PRODUCT_CATEGORY ? "Product Age (Years)" : "Business Age (years)";
  const overviewLabel = categoryId === "youtube-channels" ? "Overview of the Channel" : categoryId === "websites" ? "Overview of the Website" : categoryId === "social-media-accounts" ? "Overview of the Account" : categoryId === "apps-tools" ? "Overview of the App" : categoryId === "domains" ? "Overview of the Domain" : categoryId === PRODUCT_CATEGORY ? "Overview of the Product" : "Overview of the Business";
  const validation = validateListing(categoryId, {
    title,
    price,
    age:
      categoryId === "domains"
        ? String(quickStats.domain_age ?? "")
        : hasAgeInput(categoryId, category.quickStats)
          ? String(quickStats.age ?? "")
          : undefined,
    ageLabel,
    overview,
    overviewLabel,
    assetCount: assetRows.filter((r) => r.name.trim()).length,
    niches,
    monthlyIncome,
    incomeImageCount: incomeImages.length + Object.values(incomeMonthFiles).reduce((n, f) => n + f.length, 0) + savedOf("proof_of_income").length,
    // 28 Dec 2026: revenue read from a connection needs no screenshot.
    incomeConnected: incomeLockedInForm,
    monetization,
    dataProofs: category.hasSeoData
      ? [
          { key: "ga_images", section: "Google Analytics", values: [gaTotalUsers, gaNewUsers, gaPageViews, gaEngagementTime], imageCount: gaImages.length + savedOf("google_analytics").length + (gaConnectedInForm ? 1 : 0) },
          { key: "gsc_images", section: "Google Search Console", values: [gscClicks, gscImpressions, gscIndexed, gscNonIndexed, gscCtr], imageCount: gscImages.length + savedOf("search_console").length + (gscConnectedInForm ? 1 : 0) },
          { key: "semrush_images", section: "SEMrush", values: Object.values(semrush), imageCount: semrushImages.length + savedOf("semrush").length },
          { key: "ahrefs_images", section: "Ahrefs", values: Object.values(ahrefs), imageCount: ahrefsImages.length + savedOf("ahrefs").length },
        ]
      : [],
    accessConfirms: category.hasSeoData
      ? [
          {
            key: "ga_access",
            label: "Google Analytics: tick that you added support@durqo.com as a Viewer (or connect Google Analytics)",
            needed: !gaConnectedInForm && gaImages.length > 0,
            confirmed: gaAccessConfirmed,
          },
          {
            key: "gsc_access",
            label: "Search Console: tick that you added support@durqo.com",
            needed: !gscConnectedInForm && (gscImages.length > 0 || [gscClicks, gscImpressions, gscIndexed, gscNonIndexed, gscCtr].some((v) => v.trim() !== "" && v.trim() !== "0")),
            confirmed: gscAccessConfirmed,
          },
        ]
      : [],
  });
  const bad = (k: ListingFieldKey) => showErrors && validation.keys.has(k);


  // 28 Dec 2026 (owner: preview while listing): the listing's own columns,
  // shared by Create Business, submitFormDraft and the draft preview.
  function buildListingFields(): Record<string, unknown> {
    // Build the category-specific flat quick-stat columns.
    const quickStatColumns: Record<string, unknown> = {};
    for (const key of category.quickStats) {
      const raw = quickStats[key];
      if (raw === undefined || raw === "") continue;
      const column = QUICK_STAT_COLUMNS[key];
      if (DATE_QUICK_STAT_KEYS.has(key)) {
        if (ISO_DATE_RE.test(raw)) quickStatColumns[column] = raw;
      } else if (TEXT_QUICK_STAT_KEYS.has(key)) {
        quickStatColumns[column] = raw;
      } else {
        const n = Number(raw);
        if (!Number.isNaN(n)) quickStatColumns[column] = n;
      }
    }

    // The public listing page's "Assets included" text is derived from
    // the named structured asset rows below — one list, typed once, not
    // a separate paragraph duplicating the same information.
    const assetsSummaryText = assetRows.filter((r) => r.name.trim()).map((r) => r.name.trim()).join(", ");

    // 28 Dec 2026: the form's own values, shared by the normal insert and
    // by submitFormDraft (which only accepts these columns).
    const listingFields: Record<string, unknown> = {
      category_id: categoryId,
      title,
      business_url: businessUrl ? cleanUrl(businessUrl) : null,
      // Websites and Domains don't collect location (field is hidden
      // above for both — see the visibility condition below), so never
      // submit a stale value left over from switching categories. Was
      // only excluding "websites" until a 2026-09-12 audit caught that
      // "domains" hides the same field but wasn't in this list, letting
      // a leftover location value from an earlier category silently save.
      location: NO_LOCATION_CATEGORIES.has(categoryId) ? null : location || null,
      price: Number(price),
      discounted_price: discountedPrice ? Number(discountedPrice) : null,
      overview,
      monthly_expenses: expenses.filter((r) => r.label && r.amount).map((r) => ({ label: r.label, amount: Number(r.amount) })),
      monetization_type_ids: monetization,
      sale_includes_assets: assetsSummaryText,
      sale_includes_support: saleIncludesSupport,
      featured_requested: featuredRequested,
      ga_access_confirmed: category.hasSeoData ? gaAccessConfirmed : false,
      gsc_access_confirmed: category.hasSeoData ? gscAccessConfirmed : false,
      business_platform: categoryId === "websites" || categoryId === "e-commerce" ? businessPlatform || null : null,
      loom_video_url: loomVideoUrl || null,
      // AI Apps & Tools dropped Industry entirely (Sep 5, 2026 follow-up
      // to Design & Development New.pdf) — the Niche/Industry section is
      // hidden above for this category, so never submit a stale
      // selection left over from switching categories.
      niches: categoryId === "ai-apps-tools" ? [] : niches,
      ...quickStatColumns,
    };
    return listingFields;
  }

  // Everything stored next to the listing row (assets, Q&A, monthly income,
  // SEO numbers, social stats, YouTube tables). Used on submit and for the
  // draft preview (which doesn't confirm assets).
  async function writeChildRows(supabase: NonNullable<ReturnType<typeof createClient>>, listingId: string, confirmAssets: boolean) {
    const assetInsertRows = assetRows
      .filter((r) => r.name.trim())
      .map((r, i) => ({
        listing_id: listingId,
        position: i,
        name: r.name.trim(),
        buyer_receives: r.buyerReceives.trim() || null,
        transfer_method: r.transferMethod.trim() || null,
        note: r.note.trim() || null,
      }));
    if (assetInsertRows.length) {
      const { error } = await supabase.from("listing_assets").insert(assetInsertRows);
      if (error) throw new Error(`Saving the asset list failed: ${error.message}`);
      // Instant confirm (2026-09-12): a brand-new listing with at least
      // one named asset is confirmed the moment it's created — no
      // separate step. assets_confirmed_at isn't seller-writable under
      // RLS, so this goes through the same admin-backed Server Action
      // the edit form's save now calls inline.
      if (confirmAssets) await confirmListingAssets(listingId);
    }

    // Questions & Answers (listing_faqs) — every category, not just
    // YouTube Channels (see the Copyright Notes / Top Performing Videos
    // block below, which IS category-gated).
    const faqInsertRows = faqRows
      .filter((r) => r.question.trim() && r.answer.trim())
      .map((r, i) => ({ listing_id: listingId, question: r.question.trim(), answer: r.answer.trim(), sort_order: i }));
    if (faqInsertRows.length) {
      const { error } = await supabase.from("listing_faqs").insert(faqInsertRows);
      if (error) throw new Error(`Saving Questions & Answers failed: ${error.message}`);
    }

    const monthlyRows = monthlyIncome
      .map((val, i) => ({ month: MONTH_KEYS[i], val }))
      .filter((r) => r.val !== "")
      .map((r) => ({ listing_id: listingId, month: r.month, income: Number(r.val) }));
    if (monthlyRows.length) {
      const { error } = await supabase.from("listing_monthly_stats").insert(monthlyRows);
      if (error) throw new Error(`Saving monthly income failed: ${error.message}`);
    }

    if (category.hasSeoData) {
      const seo: Record<string, unknown> = { listing_id: listingId };
      if (gaTotalUsers) seo.ga_total_users = Number(gaTotalUsers);
      if (gaNewUsers) seo.ga_new_users = Number(gaNewUsers);
      if (gaPageViews) seo.ga_total_page_views = Number(gaPageViews);
      if (gaEngagementTime) {
        const secs = parseDurationToSeconds(gaEngagementTime);
        if (secs !== null) seo.ga_avg_engagement_seconds = secs;
      }
      if (gscClicks) seo.gsc_total_clicks = Number(gscClicks);
      if (gscImpressions) seo.gsc_total_impressions = Number(gscImpressions);
      if (gscIndexed) seo.gsc_indexed_pages = Number(gscIndexed);
      if (gscNonIndexed) seo.gsc_non_indexed_pages = Number(gscNonIndexed);
      if (gscCtr) seo.gsc_avg_ctr = Number(gscCtr);
      if (semrush.authority) seo.semrush_authority_score = Number(semrush.authority);
      if (semrush.traffic) seo.semrush_total_traffic = Number(semrush.traffic);
      if (semrush.keywords) seo.semrush_total_keywords = Number(semrush.keywords);
      if (semrush.top10) seo.semrush_top10_keywords = Number(semrush.top10);
      if (semrush.backlinks) seo.semrush_total_backlinks = Number(semrush.backlinks);
      if (ahrefs.dr) seo.ahrefs_dr = Number(ahrefs.dr);
      if (ahrefs.ur) seo.ahrefs_ur = Number(ahrefs.ur);
      if (ahrefs.refDomains) seo.ahrefs_referring_domains = Number(ahrefs.refDomains);
      if (ahrefs.keywords) seo.ahrefs_total_keywords = Number(ahrefs.keywords);
      if (ahrefs.backlinks) seo.ahrefs_total_backlinks = Number(ahrefs.backlinks);

      if (Object.keys(seo).length > 1) {
        const { error } = await supabase.from("listing_seo_data").insert(seo);
        if (error) throw new Error(`Saving SEO data failed: ${error.message}`);
      }
    }

    if (category.hasSocialStats) {
      const rows = socialStats
        .filter((r) => r.name && r.value)
        .map((r) => ({ listing_id: listingId, platform: r.name, followers: Number(r.value), url: r.url || null }));
      if (rows.length) {
        const { error } = await supabase.from("listing_social_stats").insert(rows);
        if (error) throw new Error(`Saving social stats failed: ${error.message}`);
      }
    }

    // Copyright Notes + Top Performing Videos — YouTube Channels only.
    if (categoryId === "youtube-channels") {
      if (copyrightNotes.trim()) {
        const { error } = await supabase
          .from("listing_copyright_notes")
          .insert({ listing_id: listingId, notes: copyrightNotes, updated_on: new Date().toISOString().slice(0, 10) });
        if (error) throw new Error(`Saving Copyright Notes failed: ${error.message}`);
      }
      const videoRows = topVideos
        .filter((v) => v.title)
        .map((v, i) => ({
          listing_id: listingId,
          rank: i + 1,
          title: v.title,
          video_url: v.videoUrl || null,
          views: v.views ? Number(v.views) : null,
          likes: v.likes ? Number(v.likes) : null,
          duration: v.duration || null,
          published_on: v.publishedOn || null,
        }));
      if (videoRows.length) {
        const { error } = await supabase.from("listing_top_videos").insert(videoRows);
        if (error) throw new Error(`Saving Top Performing Videos failed: ${error.message}`);
      }
      if (channelOverview) {
        const { error } = await supabase.from("listing_youtube_channel_overview").insert({
          listing_id: listingId,
          channel_title: channelOverview.channelTitle,
          channel_handle: channelOverview.channelHandle,
          channel_avatar_url: channelOverview.channelAvatarUrl,
          channel_created_on: channelOverview.channelCreatedOn,
          avg_views_per_video: channelOverview.avgViewsPerVideo,
          recent_avg_views: channelOverview.recentAvgViews,
          recent_avg_likes: channelOverview.recentAvgLikes,
          engagement_rate_percent: channelOverview.engagementRatePercent,
        });
        if (error) throw new Error(`Saving Channel Overview failed: ${error.message}`);
      }
    }

  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Required fields (Sale Includes since 2026-09-16; the rest Nov 4, 2026):
    // outline every missing one in red and list them all in one message.
    if (validation.message) {
      setShowErrors(true);
      setError(validation.message);
      requestAnimationFrame(() =>
        document.querySelector("[data-invalid]")?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      // Backend isn't connected — preview-only submit.
      setSubmitted(true);
      setTimeout(() => router.push("/dashboard/seller"), 1800);
      return;
    }

    setSaving(true);
    // Tracked outside the try block so the catch below can clean up: this
    // form does one `listings` insert followed by ~10 dependent inserts
    // (assets, monthly stats, SEO data, social stats, gallery uploads,
    // YouTube-only tables) and a failure partway through used to leave the
    // listings row sitting there anyway — a broken, incomplete
    // "pending_review" listing visible to admin and on the seller's own
    // dashboard, with no way for the seller to know it happened short of
    // noticing a duplicate after retrying. Every dependent table's
    // listing_id has `on delete cascade` (schema.sql), so deleting this one
    // row cleans up every row this attempt managed to insert before failing.
    let listingIdToRollback: string | null = null;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        throw new Error("You need to be logged in to create a listing - log in and try again.");
      }
      const sellerId = userData.user.id;

      // Sep 16, 2026 ("listing er url business name e hobe"): the public URL
      // is the business name, generated once here from the title (see
      // src/lib/slug.ts). Two sellers can title their listing the same
      // thing, so a plain insert can hit the `listings.slug` unique index —
      // retry with the next numbered suffix (title-2, title-3, ...) rather
      // than fail the whole submission over a cosmetic URL collision.
      const baseSlug = slugify(title);
      const listingFields = buildListingFields();
      let listingRow: Record<string, unknown> | null = null;
      let insertError: { message: string; code?: string } | null = null;
      if (draftId) {
        const r = await submitFormDraft(
          draftId,
          listingFields,
          Array.from({ length: 20 }, (_, i) => nextSlugAttempt(baseSlug, i + 1))
        );
        if (!r.ok) throw new Error(r.error);
        listingRow = { id: r.id };
      } else {
        for (let attempt = 1; attempt <= 20; attempt++) {
          const { data, error } = await supabase
            .from("listings")
            .insert({
              seller_id: sellerId,
              slug: nextSlugAttempt(baseSlug, attempt),
              status: "pending_review",
              ...listingFields,
            })
            .select()
            .single();
          if (!error) {
            listingRow = data;
            insertError = null;
            break;
          }
          insertError = error;
          if (error.code !== POSTGRES_UNIQUE_VIOLATION || !error.message?.includes("slug")) break;
        }
      }
      if (insertError || !listingRow) throw new Error(insertError?.message ?? "Could not create the listing.");

      const listingId = listingRow.id as string;
      listingIdToRollback = listingId;

      await writeChildRows(supabase, listingId, true);
      // Connected numbers are locked; put the connected ones back (owner, 28 Dec 2026).
      await restoreMyConnectedData(listingId).catch(() => null);

      await uploadGallery(supabase, sellerId, listingId, incomeImages, "proof_of_income");
      for (const [month, files] of Object.entries(incomeMonthFiles)) {
        if (files.length) await uploadGallery(supabase, sellerId, listingId, files, "proof_of_income", month);
      }
      await uploadGallery(supabase, sellerId, listingId, gaImages, "google_analytics");
      await uploadGallery(supabase, sellerId, listingId, gscImages, "search_console");
      await uploadGallery(supabase, sellerId, listingId, semrushImages, "semrush");
      await uploadGallery(supabase, sellerId, listingId, ahrefsImages, "ahrefs");
      if (categoryId === "youtube-channels") {
        await uploadGallery(supabase, sellerId, listingId, copyrightImages, "copyright_notes");
      }

      trackListingSubmitted({ category: categoryId, price: Number(price) });
      // 2026-09-19 request: seller gets a "submitted, now under review"
      // confirmation, admin gets notified with a direct review link — fire
      // and forget, same as notifySellerAccountCreated() on the register
      // flow, since notifyListingSubmitted() already swallows its own
      // errors and shouldn't delay or block the success screen below.
      notifyListingSubmitted(listingId);
      setSubmitted(true);
      if (category.hasSeoData && !gaConnectedInForm) {
        setCreatedListingId(listingId);
      } else {
        setTimeout(() => router.push("/dashboard/seller"), 1500);
      }
    } catch (err) {
      // Roll back the partially-created listing rather than leaving a
      // broken, incomplete "pending_review" row behind — see the comment
      // where listingIdToRollback is declared above. Best-effort: if the
      // delete itself fails (e.g. the connection just dropped), the
      // original error is still what the seller sees, not this one.
      if (listingIdToRollback && draftId) {
        // A form draft keeps its connections and uploads: it goes back to
        // being a private draft so the seller can fix the problem and retry.
        try {
          await revertFormDraft(listingIdToRollback);
        } catch (cleanupErr) {
          console.error("[new listing] draft revert failed:", cleanupErr);
        }
      } else if (listingIdToRollback) {
        try {
          await rollbackNewListing(listingIdToRollback);
        } catch (cleanupErr) {
          console.error("[new listing] rollback delete failed:", cleanupErr);
        }
      }
      setError(err instanceof Error ? err.message : "Something went wrong creating the listing.");
    } finally {
      setSaving(false);
    }
  }

  // Shown once instead of the form, right after a successful submit, for
  // categories that carry Google Analytics data — a one-time chance to
  // connect the live OAuth panel (see GoogleAnalyticsLivePanel.tsx) in the
  // same flow as listing creation, rather than making the seller find the
  // Connect button on the dashboard's listings table afterward.
  if (createdListingId) {
    return (
      <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
        <div className="mx-auto max-w-lg rounded-xl border border-rule bg-paper-raised p-8 text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-hover">
            <CheckCircle2 size={24} />
          </span>
          <h2 className="mb-2 text-xl text-ink">Listing submitted for review</h2>
          <p className="mb-6 text-sm text-ink-faint">
            A Durqo team member verifies every listing before it goes live. While you wait, want to connect Google
            Analytics now so live stats are ready as soon as it&rsquo;s approved?
          </p>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <a
              href={`/api/google-analytics/connect?listingId=${createdListingId}`}
              className="flex items-center gap-1.5 rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              <BarChart3 size={15} /> Connect Google Analytics now
            </a>
            <button
              type="button"
              onClick={() => router.push("/dashboard/seller")}
              className="rounded-md border border-rule-strong px-5 py-2.5 text-sm font-semibold text-ink-soft hover:border-brand-strong hover:text-brand-strong"
            >
              Skip, do it later
            </button>
          </div>
          <p className="mt-5 text-xs text-ink-faint">
            Taking you to your dashboard in {gaScreenSecondsLeft}s&hellip;
          </p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <form noValidate onSubmit={handleSubmit} className="flex max-w-4xl flex-col gap-7 [counter-reset:formsec]">
        <div>
          <h2 className="mb-1 text-xl">Add New Business</h2>
          <p className="text-sm text-ink-faint">Every listing is reviewed by Durqo before it is published. Verification is not mandatory to publish; buyers see whatever has been verified.</p>
        </div>

        {resumedDraftTitle && draftId && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-strong/40 bg-brand-soft/30 px-4 py-3 text-sm text-ink">
            <span className="flex-1">
              Continuing your saved draft for <b>{resumedDraftTitle}</b>. Everything you saved, its connections and uploaded documents are kept; fill in the rest and press Create Business.
            </span>
            <button
              type="button"
              onClick={() => {
                setDraftId(null);
                setResumedDraftTitle(null);
                setDraftDocs([]);
                setDraftIncomeConns([]);
                setGaConnectedInForm(false);
                setGscConnectedInForm(false);
                setTitle("");
                setBusinessUrl("");
                setDraftSavedAt(null);
                setDraftMsg(null);
                setSavedImgs([]);
                if (blankForm.current) restoreFormState(blankForm.current);
                setMonthlyIncome(Array(12).fill(""));
                setPendingIncome(null);
              }}
              className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong"
            >
              Start a new listing instead
            </button>
          </div>
        )}

        <BadgeRuleBox categoryId={categoryId} categoryName={category.name} />

        <Section title="Business Basics">
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2" data-title-field>
          <Field invalid={bad("title")} label={categoryId === "youtube-channels" ? "Channel Name" : categoryId === "websites" ? "Website title" : categoryId === "social-media-accounts" ? "Account Name" : categoryId === "apps-tools" ? "App Name" : categoryId === "domains" ? "Domain Name" : categoryId === PRODUCT_CATEGORY ? "Product title" : "Business title"}>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Southbound Coffee Co." className={inputCls} />
          </Field>
          <Field label="Category">
            <select value={categoryId} onChange={(e) => handleCategoryChange(e.target.value)} className={inputCls}>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>

        {/* Business Location: not collected for Websites (Sep 2026 revision —
            the user asked for it to be dropped from this category, unlike
            E-commerce and every other category where it's still shown and
            still feeds the "Business Location" Quick Stat). Labels below
            switch to "Channel Name/URL/Location" for YouTube Channels
            (Design & Development New.pdf, Sep 4 2026) — same underlying
            fields/columns, just different copy for that category. */}
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
          <Field label={categoryId === "youtube-channels" ? "Channel URL" : categoryId === "websites" ? "Website URL" : categoryId === "social-media-accounts" ? "Account URL" : categoryId === "apps-tools" ? "App URL" : categoryId === "domains" ? "Domain URL" : categoryId === PRODUCT_CATEGORY ? "Product URL" : "Business URL"} className={categoryId === "websites" ? "sm:col-span-2" : undefined}>
            <input
              type="url"
              value={businessUrl}
              onChange={(e) => setBusinessUrl(e.target.value)}
              onBlur={(e) => categoryId === "youtube-channels" && fetchChannelInfo(e.target.value)}
              placeholder="https://"
              className={inputCls}
            />
            {categoryId === "youtube-channels" && channelLookup === "loading" && <p className="mt-1 text-xs text-ink-faint">Fetching channel details from YouTube…</p>}
            {categoryId === "youtube-channels" && channelLookup === "done" && <p className="mt-1 text-xs text-brand-strong">Channel details fetched - Total Subscribers, Total Views, Total Videos, and Channel Age are filled in automatically from YouTube.</p>}
            {categoryId === "youtube-channels" && channelLookup === "error" && <p className="mt-1 text-xs text-danger">Couldn&apos;t fetch channel details from YouTube - double-check the Channel URL and click away from the field again to retry.</p>}
          </Field>
          {!NO_LOCATION_CATEGORIES.has(categoryId) && (
            <Field label={categoryId === "youtube-channels" ? "Channel location" : categoryId === "social-media-accounts" ? "Account location" : categoryId === "apps-tools" ? "App location" : "Business location"}>
              <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country (or Remote)" className={inputCls} />
            </Field>
          )}
        </div>
        </Section>

        {categoryId === "youtube-channels" && (
          <Section title="Connect Your YouTube Channel" hint="The quickest way to verify: one connection covers ownership, views and (for monetized channels) revenue.">
            <div id="connect-youtube" className="scroll-mt-48" />
            <YouTubeConnectInForm draftId={draftId} ensureDraft={ensureDraft} monthKeys={MONTH_KEYS} onState={onYtState} />
          </Section>
        )}

        {/* Platform — Websites/E-commerce only (Sep 19, 2026 request, changed
            to multi-select same day — a business can be built on more than
            one platform, e.g. a storefront plus a separate blog): same
            checkbox-grid multi-select mechanism as Android & iOS Apps'
            "Platform" quick stat below, storing a comma-separated string of
            ids in businessPlatform (see src/lib/business-platforms.ts for
            why this is a separate field entirely, not that one — the ids
            aren't from the same list). */}
        {(categoryId === "websites" || categoryId === "e-commerce") && (
          <Section title="Platform" hint="Select every platform this business is built on.">
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {(categoryId === "websites" ? WEBSITE_PLATFORMS : ECOMMERCE_PLATFORMS).map((p) => {
                const selected = businessPlatform.split(",").filter(Boolean);
                return (
                  <label key={p.id} className="flex items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.includes(p.id)}
                      onChange={() => {
                        const next = selected.includes(p.id) ? selected.filter((id) => id !== p.id) : [...selected, p.id];
                        setBusinessPlatform(next.join(","));
                      }}
                      className="accent-brand-strong"
                    />
                    {p.name}
                  </label>
                );
              })}
            </div>
          </Section>
        )}

        <Section title="Price">
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
          <Field invalid={bad("price")} label="Asking price (USD)">
            <input required type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="75000" className={inputCls} />
          </Field>
          <Field label="Discounted price (USD, optional)">
            <input type="number" min="0" value={discountedPrice} onChange={(e) => setDiscountedPrice(e.target.value)} placeholder="" className={inputCls} />
          </Field>
        </div>
        </Section>

        {/* Quick Statistics: computed automatically after publish for every
            category except Domains (see NO_AUTO_QUICK_STAT_CATEGORY above) —
            so there's no manual "Quick Statistics" block here for those.
            Business Age has no other source anywhere on this form, so it
            stays a plain input (not grouped under a Quick Statistics
            heading); Articles Posted is the same for Websites specifically. */}
        {categoryId === NO_AUTO_QUICK_STAT_CATEGORY ? (
          <Section title="Quick Statistics" hint={`Fields shown are specific to ${category.name}.`}>
            <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
              {category.quickStats.map((key: QuickStatKey) => (
                <Field key={key} invalid={key === "domain_age" && bad("age")} label={QUICK_STAT_LABELS[key]}>
                  <input
                    value={quickStats[key] ?? ""}
                    onChange={(e) => setQuickStats((prev) => ({ ...prev, [key]: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
              ))}
            </div>
          </Section>
        ) : categoryId === "youtube-channels" ? (
          // Sep 4 2026 follow-up: this used to be a manual "Channel
          // Statistics" section (Total Subscribers/Total Views/Total
          // Videos/Channel Age), but all four are now fully covered by
          // fetchChannelInfo() firing on the Channel URL field's onBlur
          // above — the user asked to drop the redundant manual inputs
          // entirely ("list korar somoi eita input deyar dorkar nei karon
          // other sob data theke ei gulo peye jasse") since sellers were
          // being asked to type numbers the app already fetches itself.
          // quickStats.subscribers/.total_views/.total_videos/.channel_age
          // are still set — just silently, by that lookup — and still get
          // submitted below; there's simply no visible input for them
          // anymore, on this form or on ListingEditForm.
          null
        ) : (
          category.quickStats.includes("age") && (
            <Section title="Business Details">
              <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                <Field invalid={bad("age")} label={ageLabel}>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={quickStats.age ?? ""}
                    onChange={(e) => setQuickStats((prev) => ({ ...prev, age: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
                {category.quickStats.includes("articles_posted") && (
                  <Field label="Articles Posted">
                    <input
                      type="number"
                      min="0"
                      value={quickStats.articles_posted ?? ""}
                      onChange={(e) => setQuickStats((prev) => ({ ...prev, articles_posted: e.target.value }))}
                      className={inputCls}
                    />
                  </Field>
                )}
                {/* Active Subscribers — SaaS only (Design & Development New
                    1.pdf, Sep 5, 2026), replacing "Articles Posted" for this
                    category. Same plain manual input mechanism as Articles
                    Posted, just a distinct QuickStatKey/column so that
                    field stays untouched for Websites/E-commerce. */}
                {category.quickStats.includes("active_subscribers") && (
                  <Field label="Active Subscribers">
                    <input
                      type="number"
                      min="0"
                      value={quickStats.active_subscribers ?? ""}
                      onChange={(e) => setQuickStats((prev) => ({ ...prev, active_subscribers: e.target.value }))}
                      className={inputCls}
                    />
                  </Field>
                )}
                {/* Total Followers — Social Media Accounts only (Design &
                    Development New.pdf, Sep 5, 2026). A plain manual input,
                    not computed from Social Stats — see the carve-out for
                    this category in computeAutoQuickStats() in
                    map-listing.ts. */}
                {categoryId === "social-media-accounts" && (
                  <Field label="Total Followers">
                    <input
                      type="number"
                      min="0"
                      value={quickStats.followers ?? ""}
                      onChange={(e) => setQuickStats((prev) => ({ ...prev, followers: e.target.value }))}
                      className={inputCls}
                    />
                  </Field>
                )}
              </div>
            </Section>
          )
        )}

        {categoryId === "newsletters" && (
          <Section
            title="Newsletter Statistics"
            hint="Your subscribers are your traffic. Shown as Quick Stats on your published listing; verify them under Business ownership or with screenshots of your newsletter tool."
          >
            <NewsletterStats
              values={quickStats}
              onChange={(key, value) => setQuickStats((prev) => ({ ...prev, [key]: value }))}
              inputClassName={inputCls}
            />
          </Section>
        )}

        {/* App Statistics — Android & iOS Apps only (Design & Development
            New.pdf, "Update the Apps & Tools category to Android & iOS
            Apps" revision, Sep 5, 2026): replaces the generic "Quick
            Statistics" heading for this category with Rating/Reviews/
            Downloads-Installs/Store Price. Plain manual number inputs
            (rating/total_reviews/total_downloads columns already existed in
            the schema from day one; store_price is new, migration 020) —
            step="any" deliberately, not a fixed step like "0.5" or "0.1":
            a mismatched decimal value under a fixed step silently blocks
            native HTML5 form submission with no console error or network
            request (see the PixelMind AI Design Studio submit-button bug,
            same day) — step="any" keeps the numeric input/keyboard without
            that risk. */}
        {categoryId === "apps-tools" && (
          <Section title="App Statistics" hint="Shown on your published listing instead of Quick Statistics.">
            <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
              <Field label="Rating">
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="any"
                  value={quickStats.rating ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, rating: e.target.value }))}
                  placeholder="4.5"
                  className={inputCls}
                />
              </Field>
              <Field label="Reviews">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={quickStats.total_reviews ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, total_reviews: e.target.value }))}
                  placeholder="1200"
                  className={inputCls}
                />
              </Field>
              <Field label="Downloads/Installs">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={quickStats.total_downloads ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, total_downloads: e.target.value }))}
                  placeholder="50000"
                  className={inputCls}
                />
              </Field>
              <Field label="Store Price (USD)">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={quickStats.store_price ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, store_price: e.target.value }))}
                  placeholder="0 for free"
                  className={inputCls}
                />
              </Field>
            </div>
          </Section>
        )}

        {/* Platform — Android & iOS Apps only (Design & Development New.pdf,
            same revision). Originally a single-select; changed to a
            multi-select checkbox grid (Sep 5, 2026 follow-up — a seller can
            list an app as available on both iOS and Android) storing a
            comma-separated string of ids in quickStats.platform (see
            TEXT_QUICK_STAT_KEYS above), same mechanism as Business
            Type/Account Type below. */}
        {categoryId === "apps-tools" && (
          <Section title="Platform" hint="Select every platform this app is available on - shown as a Quick Stat on your published listing.">
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {APP_PLATFORMS.map((p) => {
                const selected = (quickStats.platform ?? "").split(",").filter(Boolean);
                return (
                  <label key={p.id} className="flex items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.includes(p.id)}
                      onChange={() => {
                        const next = selected.includes(p.id) ? selected.filter((id) => id !== p.id) : [...selected, p.id];
                        setQuickStats((prev) => ({ ...prev, platform: next.join(",") }));
                      }}
                      className="accent-brand-strong"
                    />
                    {p.name}
                  </label>
                );
              })}
            </div>
          </Section>
        )}

        {/* Startup Details — Startup Business only (user request, Sep 5,
            2026): Funding Stage (single-select — a startup is only ever at
            one stage, so a plain <select> rather than the checkbox-grid
            multi-select mechanism the rest of this form uses, stored as a
            single plain-text id in quickStats.funding_stage, see
            TEXT_QUICK_STAT_KEYS above) plus Funding Raised/Team Size (plain
            manual numeric inputs, same treatment as Android & iOS Apps'
            Store Price/Rating/etc). */}
        {categoryId === "startup-business" && (
          <Section title="Startup Details" hint="Shown as Quick Stats on your published listing.">
            <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
              <Field label="Funding Stage">
                <select
                  value={quickStats.funding_stage ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, funding_stage: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">Select a stage</option>
                  {FUNDING_STAGES.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Funding Raised (USD)">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={quickStats.funding_raised ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, funding_raised: e.target.value }))}
                  placeholder="0 if bootstrapped"
                  className={inputCls}
                />
              </Field>
              <Field label="Team Size">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={quickStats.team_size ?? ""}
                  onChange={(e) => setQuickStats((prev) => ({ ...prev, team_size: e.target.value }))}
                  placeholder="5"
                  className={inputCls}
                />
              </Field>
            </div>
          </Section>
        )}

        {/* Business Type — E-commerce, AI Apps & Tools and Startup Business
            (Sep 5, 2026 requests). Stored as a comma-separated string of
            ids in quickStats.business_type (see TEXT_QUICK_STAT_KEYS
            above), the same free-text-like column shape "location" already
            uses, so it needs no dedicated state or submit-path changes —
            just this checkbox grid toggling that one string. AI Apps &
            Tools shows its own curated option list (src/lib/ai-business-
            types.ts — which major AI model the app is built on) and
            Startup Business shows its own list (src/lib/startup-business-
            models.ts — B2B/B2C/Marketplace/etc, labeled "Business Model" on
            the public listing page) instead of E-commerce's business-model
            list, same column/mechanism, picked by category the same way
            the Niche/Industry section below
            switches lists. buildQuickStats() in map-listing.ts joins the
            ids into display names (using the right map for the category)
            before the public listing page's Quick Statistics grid renders
            it. */}
        {(categoryId === "e-commerce" || categoryId === "ai-apps-tools" || categoryId === "startup-business") && (
          <Section
            title={categoryId === "startup-business" ? "Business Model" : "Business Type"}
            hint={
              categoryId === "ai-apps-tools"
                ? "Select every AI model this app or tool is built on - shown as a Quick Stat on your published listing."
                : categoryId === "startup-business"
                  ? "Select every business model this startup runs on - shown as a Quick Stat on your published listing."
                  : "Select every business model this store uses - shown as a Quick Stat on your published listing."
            }
          >
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {(categoryId === "ai-apps-tools" ? AI_BUSINESS_TYPES : categoryId === "startup-business" ? STARTUP_BUSINESS_MODELS : BUSINESS_TYPES).map((t) => {
                const selected = (quickStats.business_type ?? "").split(",").filter(Boolean);
                return (
                  <label key={t.id} className="flex items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.includes(t.id)}
                      onChange={() => {
                        const next = selected.includes(t.id) ? selected.filter((id) => id !== t.id) : [...selected, t.id];
                        setQuickStats((prev) => ({ ...prev, business_type: next.join(",") }));
                      }}
                      className="accent-brand-strong"
                    />
                    {t.name}
                  </label>
                );
              })}
            </div>
          </Section>
        )}

        {/* Account Type — Social Media Accounts only (Design & Development
            New.pdf, Sep 5, 2026). Same mechanism as Business Type above:
            a comma-separated string of ids in quickStats.account_type (see
            TEXT_QUICK_STAT_KEYS above), joined into display names by
            buildQuickStats() in map-listing.ts before the public listing
            page's Quick Statistics grid renders it. */}
        {categoryId === "social-media-accounts" && (
          <Section title="Account Type" hint="Select every platform this account is on - shown as a Quick Stat on your published listing.">
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {ACCOUNT_TYPES.map((t) => {
                const selected = (quickStats.account_type ?? "").split(",").filter(Boolean);
                return (
                  <label key={t.id} className="flex items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.includes(t.id)}
                      onChange={() => {
                        const next = selected.includes(t.id) ? selected.filter((id) => id !== t.id) : [...selected, t.id];
                        setQuickStats((prev) => ({ ...prev, account_type: next.join(",") }));
                      }}
                      className="accent-brand-strong"
                    />
                    {t.name}
                  </label>
                );
              })}
            </div>
          </Section>
        )}

        {/* "Industry" is SaaS's own name for this same Niche selector
            (Design & Development New 1.pdf, Sep 5, 2026) — a shared curated
            option list (src/lib/industries.ts), but stored in the same
            `niches` state/column as every other category, same treatment as
            "Account Location" being just `location` under a different label
            for Social Media Accounts. AI Apps & Tools originally shared this
            same Industry mechanism (Design & Development New.pdf) but the
            user asked (Sep 5, 2026 follow-up) to drop Industry from this
            category entirely — not just hide it from Quick Statistics, but
            remove the selector from the form too — so the whole section is
            skipped for ai-apps-tools rather than falling back to a generic
            "Niche" section. */}
        {categoryId !== "ai-apps-tools" && (
          <Section
            invalid={bad("niche")}
            title={INDUSTRY_ID_SPACE_CATEGORIES.has(categoryId) ? "Industry" : "Niche"}
            hint={INDUSTRY_ID_SPACE_CATEGORIES.has(categoryId) ? "Select every industry this business fits - shown on your published listing." : "Select every niche this business fits - shown on your published listing."}
          >
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {/* Android & iOS Apps has its own curated Niche list (src/lib/
                  app-niches.ts, Design & Development New.pdf, Sep 5, 2026) —
                  same "Niche" label as the generic case, just a different
                  option list, same treatment as SaaS's Industry swap above. */}
              {(INDUSTRY_ID_SPACE_CATEGORIES.has(categoryId) ? INDUSTRIES : categoryId === "apps-tools" ? APP_NICHES : NICHES).map((n) => (
                <label key={n.id} className="flex items-center gap-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={niches.includes(n.id)}
                    onChange={() =>
                      setNiches((prev) => (prev.includes(n.id) ? prev.filter((id) => id !== n.id) : [...prev, n.id]))
                    }
                    className="accent-brand-strong"
                  />
                  {n.name}
                </label>
              ))}
            </div>
          </Section>
        )}

        <Section invalid={bad("overview")} title={overviewLabel}>
          <OverviewEditor
            value={overview}
            onChange={setOverview}
            placeholder={
              categoryId === "websites"
                ? "What does the website do, how is it monetized, and why are you selling?"
                : categoryId === "social-media-accounts"
                  ? "What is the account about, how is it monetized, and why are you selling?"
                  : categoryId === PRODUCT_CATEGORY
                    ? "What does the product do, who uses it, how does it earn, and why are you selling?"
                    : "What does the business do, how is it monetized, and why are you selling?"
            }
            className={`${inputCls} w-full`}
          />
        </Section>

        <Section invalid={bad("income_images")} title="Proof of Revenue" hint={
            ytRevenueRead || draftIncomeConns.some((c) => c.status === "active")
              ? "Monthly revenue for the last 12 months, read from your connected account and updated daily. No proof images needed."
              : "Monthly revenue for the last 12 months: all money the business took in, before expenses (leave empty if there is no revenue yet, it will show as $0). If you enter revenue, upload at least one proof image, or connect your income source."
          }>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-ink-soft">1 · Enter the data</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {MONTHS.map((m, i) => (
              <Field key={m} label={m}>
                <input
                  type="number"
                  min="0"
                  value={monthlyIncome[i]}
                  onChange={(e) => setMonthlyIncome((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
                  readOnly={incomeLockedInForm}
                  className={`${inputCls} ${incomeLockedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`}
                />
              </Field>
            ))}
          </div>
          <RevenueVerifyOptions
            months={incomeMonths ?? []}
            monthFiles={incomeMonthFiles}
            setMonthFiles={setIncomeMonthFiles}
            otherFiles={incomeImages}
            setOtherFiles={setIncomeImages}
            loomUrl={loomVideoUrl}
            setLoomUrl={setLoomVideoUrl}
            draftId={draftId}
            ensureDraft={ensureDraft}
            incomeConns={draftIncomeConns}
            reloadDraft={reloadDraft}
            youtubeConnected={ytConnected}
            categoryId={categoryId}
            revenueConnected={ytRevenueRead || draftIncomeConns.some((c) => c.status === "active")}
            savedImages={savedOf("proof_of_income")}
            onRemoveSaved={removeSaved}
          />
        </Section>

        <Section title="Monthly Expenses">
          <div className="flex flex-col gap-2">
            {expenses.map((row, i) => (
              <div key={i} className="flex gap-2">
                <input placeholder="Label (e.g. Hosting)" value={row.label} onChange={(e) => setExpenses(expenses.map((r, idx) => (idx === i ? { ...r, label: e.target.value } : r)))} className={`${inputCls} flex-grow`} />
                <input placeholder="Amount" type="number" value={row.amount} onChange={(e) => setExpenses(expenses.map((r, idx) => (idx === i ? { ...r, amount: e.target.value } : r)))} className={`${inputCls} w-32`} />
                <button type="button" onClick={() => setExpenses(expenses.filter((_, idx) => idx !== i))} className="grid w-9 shrink-0 place-items-center rounded-md border border-rule-strong text-ink-faint hover:border-danger hover:text-danger">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => setExpenses([...expenses, { label: "", amount: "" }])} className="flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-strong">
              <Plus size={14} /> Add expense
            </button>
          </div>
        </Section>

        {category.hasMonetization && (
          <Section invalid={bad("monetization")} title="Monetization Methods">
            <div className="grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-xl border border-rule bg-paper-raised p-4 sm:grid-cols-3">
              {/* Social Media Accounts, SaaS, AI Apps & Tools and Android &
                  iOS Apps each see their own curated subset of the shared
                  monetization list (Design & Development New.pdf / New
                  1.pdf / New.pdf / New.pdf, Sep 5, 2026) — see
                  SOCIAL_MEDIA_MONETIZATION_IDS / SAAS_MONETIZATION_IDS /
                  AI_APPS_TOOLS_MONETIZATION_IDS / ANDROID_IOS_APPS_
                  MONETIZATION_IDS in monetization-types.ts. Every other
                  category keeps seeing the full generic list, unchanged. */}
              {(categoryId === "social-media-accounts"
                ? MONETIZATION_TYPES.filter((m) => SOCIAL_MEDIA_MONETIZATION_IDS.includes(m.id))
                : categoryId === "saas"
                  ? MONETIZATION_TYPES.filter((m) => SAAS_MONETIZATION_IDS.includes(m.id))
                  : categoryId === "ai-apps-tools"
                    ? MONETIZATION_TYPES.filter((m) => AI_APPS_TOOLS_MONETIZATION_IDS.includes(m.id))
                    : categoryId === "apps-tools"
                      ? MONETIZATION_TYPES.filter((m) => ANDROID_IOS_APPS_MONETIZATION_IDS.includes(m.id))
                      : categoryId === "startup-business"
                        ? MONETIZATION_TYPES.filter((m) => STARTUP_BUSINESS_MONETIZATION_IDS.includes(m.id))
                        : MONETIZATION_TYPES
              ).map((m) => (
                <label key={m.id} className="flex items-center gap-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={monetization.includes(m.id)}
                    onChange={() =>
                      setMonetization((prev) => (prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]))
                    }
                    className="accent-brand-strong"
                  />
                  {m.name}
                </label>
              ))}
            </div>
          </Section>
        )}

        {category.hasSeoData && (
          <>
            <Section invalid={bad("ga_images") || bad("ga_access")} title="Google Analytics Data" hint="Engagement statistics, last 12 months. If you enter any data here, upload at least one screenshot.">
              <div id="connect-ga" className="scroll-mt-48" />
              <GaConnectInForm draftId={draftId} ensureDraft={ensureDraft} onTotals={onGaTotals} onConnectedChange={setGaConnectedInForm} />
              <div className="mb-5 grid gap-4 sm:grid-cols-3">
                <Field label="Total Users"><input value={gaTotalUsers} onChange={(e) => setGaTotalUsers(e.target.value)} readOnly={gaConnectedInForm} className={`${inputCls} ${gaConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="New Users"><input value={gaNewUsers} onChange={(e) => setGaNewUsers(e.target.value)} readOnly={gaConnectedInForm} className={`${inputCls} ${gaConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Total Page Views"><input value={gaPageViews} onChange={(e) => setGaPageViews(e.target.value)} readOnly={gaConnectedInForm} className={`${inputCls} ${gaConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Avg. Engagement Time"><input placeholder="1m 26s" value={gaEngagementTime} onChange={(e) => setGaEngagementTime(e.target.value)} readOnly={gaConnectedInForm} className={`${inputCls} ${gaConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
              </div>
              <ImageGallery
                label="Google Analytics Images"
                hint={
                  gaConnectedInForm
                    ? "Not needed: Google Analytics is connected, so the numbers are read from Google and updated daily."
                    : "Add support@durqo.com as a Viewer on your GA account, and attach screenshots here so we can verify the data."
                }
                files={gaImages}
                setFiles={setGaImages}
                saved={savedOf("google_analytics")}
                onRemoveSaved={removeSaved}
              />
              {!gaConnectedInForm && (
              <label className="mt-4 flex items-start gap-2.5 rounded-md border border-rule-strong bg-paper p-3 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={gaAccessConfirmed}
                  onChange={(e) => setGaAccessConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                />
                <span>
                  I&rsquo;ve added <span className="mono text-ink">support@durqo.com</span> as a Viewer on this site&rsquo;s Google Analytics 4 property (Admin &rarr; Property Access Management &rarr; Add users). Our team will check it before publishing - access can be removed once your listing is live.
                  <span className="mt-1 block font-semibold text-ink">Required when you upload screenshots (not needed if Google Analytics is connected above).</span>
                </span>
              </label>
              )}
            </Section>

            <Section invalid={bad("gsc_images") || bad("gsc_access")} title="Google Search Console Data" hint="Engagement statistics, last 12 months. If you enter any data here, upload at least one screenshot.">
              <div id="connect-gsc" className="scroll-mt-48" />
              <GscConnectInForm draftId={draftId} ensureDraft={ensureDraft} onTotals={onGscTotals} onConnectedChange={setGscConnectedInForm} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Total Clicks"><input value={gscClicks} onChange={(e) => setGscClicks(e.target.value)} readOnly={gscConnectedInForm} className={`${inputCls} ${gscConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Total Impressions"><input value={gscImpressions} onChange={(e) => setGscImpressions(e.target.value)} readOnly={gscConnectedInForm} className={`${inputCls} ${gscConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Indexed Pages"><input value={gscIndexed} onChange={(e) => setGscIndexed(e.target.value)} readOnly={gscConnectedInForm} className={`${inputCls} ${gscConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Non-Indexed Pages"><input value={gscNonIndexed} onChange={(e) => setGscNonIndexed(e.target.value)} readOnly={gscConnectedInForm} className={`${inputCls} ${gscConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
                <Field label="Average CTR (%)"><input value={gscCtr} onChange={(e) => setGscCtr(e.target.value)} readOnly={gscConnectedInForm} className={`${inputCls} ${gscConnectedInForm ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} /></Field>
              </div>
              <ImageGallery
                label="Google Search Console Images"
                hint={
                  gscConnectedInForm
                    ? "Not needed: Search Console is connected, so the numbers are read from Google and updated daily."
                    : "Add support@durqo.com with Restricted access to your Search Console account, and attach screenshots here."
                }
                files={gscImages}
                setFiles={setGscImages}
                saved={savedOf("search_console")}
                onRemoveSaved={removeSaved}
              />
              {!gscConnectedInForm && (
              <label className="mt-4 flex items-start gap-2.5 rounded-md border border-rule-strong bg-paper p-3 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={gscAccessConfirmed}
                  onChange={(e) => setGscAccessConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                />
                <span>
                  I&rsquo;ve added <span className="mono text-ink">support@durqo.com</span> with Restricted access on this site&rsquo;s Google Search Console property (Settings &rarr; Users and permissions &rarr; Add user). Our team will check it before publishing - access can be removed once your listing is live.
                  <span className="mt-1 block font-semibold text-ink">Required when you enter Search Console data or screenshots.</span>
                </span>
              </label>
              )}
            </Section>

            <Section invalid={bad("semrush_images")} title="SEMrush Data" hint="If you enter any data here, upload at least one screenshot.">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Authority Score"><input value={semrush.authority} onChange={(e) => setSemrush({ ...semrush, authority: e.target.value })} className={inputCls} /></Field>
                <Field label="Total Organic Traffic"><input value={semrush.traffic} onChange={(e) => setSemrush({ ...semrush, traffic: e.target.value })} className={inputCls} /></Field>
                <Field label="Total Organic Keywords"><input value={semrush.keywords} onChange={(e) => setSemrush({ ...semrush, keywords: e.target.value })} className={inputCls} /></Field>
                <Field label="Top 10 Organic Keywords"><input value={semrush.top10} onChange={(e) => setSemrush({ ...semrush, top10: e.target.value })} className={inputCls} /></Field>
                <Field label="Total Backlinks"><input value={semrush.backlinks} onChange={(e) => setSemrush({ ...semrush, backlinks: e.target.value })} className={inputCls} /></Field>
              </div>
              <ImageGallery label="SEMrush Data Images" files={semrushImages} setFiles={setSemrushImages} saved={savedOf("semrush")} onRemoveSaved={removeSaved} />
            </Section>

            <Section invalid={bad("ahrefs_images")} title="Ahrefs Data" hint="If you enter any data here, upload at least one screenshot.">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="DR Rating"><input value={ahrefs.dr} onChange={(e) => setAhrefs({ ...ahrefs, dr: e.target.value })} className={inputCls} /></Field>
                <Field label="UR Rating"><input value={ahrefs.ur} onChange={(e) => setAhrefs({ ...ahrefs, ur: e.target.value })} className={inputCls} /></Field>
                <Field label="Referring Domains"><input value={ahrefs.refDomains} onChange={(e) => setAhrefs({ ...ahrefs, refDomains: e.target.value })} className={inputCls} /></Field>
                <Field label="Total Keywords"><input value={ahrefs.keywords} onChange={(e) => setAhrefs({ ...ahrefs, keywords: e.target.value })} className={inputCls} /></Field>
                <Field label="Total Backlinks"><input value={ahrefs.backlinks} onChange={(e) => setAhrefs({ ...ahrefs, backlinks: e.target.value })} className={inputCls} /></Field>
              </div>
              <ImageGallery label="Ahrefs Data Images" files={ahrefsImages} setFiles={setAhrefsImages} saved={savedOf("ahrefs")} onRemoveSaved={removeSaved} />
            </Section>
          </>
        )}

        {categoryId === "youtube-channels" && (
          <Section title="Copyright Notes" hint="Any copyright claims/strikes on your videos or shorts, and how they affect monetization.">
            <textarea
              rows={4}
              value={copyrightNotes}
              onChange={(e) => setCopyrightNotes(e.target.value)}
              placeholder={"e.g. 2 copyright notes found on videos\n1 video is tagged as \"This video is ineligible to earn...\"\nNo copyright notes found on shorts"}
              className={`${inputCls} w-full`}
            />
            <p className="mt-1.5 text-xs text-ink-faint">One note per line - shown as a list on your published listing, with today&rsquo;s date as the &ldquo;last updated&rdquo; stamp.</p>
            <ImageGallery
              label="Proof of Copyright Notes"
              hint="Screenshot(s) of the Copyright Notices page in YouTube Studio."
              files={copyrightImages}
              setFiles={setCopyrightImages}
              saved={savedOf("copyright_notes")}
              onRemoveSaved={removeSaved}
            />
          </Section>
        )}

        {categoryId === "youtube-channels" && (
          <Section title="Top Performing Videos" hint={ytConnected ? "Read from your connected YouTube channel (most-viewed videos, last 12 months). Locked while connected and updated every day." : "Up to 5 of your channel's best-performing videos - shown publicly with a thumbnail pulled from each video URL. Connect YouTube above and your 5 most-viewed videos are filled in for you."}>
            <div className="flex flex-col gap-4">
              {topVideos.map((v, i) => (
                <div key={i} className="rounded-xl border border-rule bg-paper-raised p-4">
                  <h5 className="mb-3 text-sm font-semibold text-ink-soft">Video {i + 1}</h5>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Video URL" className="sm:col-span-2">
                      <input
                        type="url"
                        placeholder="https://www.youtube.com/watch?v=..."
                        value={v.videoUrl}
                        onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, videoUrl: e.target.value } : row)))}
                        onBlur={(e) => fetchVideoInfo(i, e.target.value)}
                        readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`}
                      />
                      {videoLookup[i] === "loading" && <p className="mt-1 text-xs text-ink-faint">Fetching details from YouTube…</p>}
                      {videoLookup[i] === "done" && <p className="mt-1 text-xs text-brand-strong">Auto-filled from YouTube - edit any field if needed.</p>}
                      {videoLookup[i] === "error" && <p className="mt-1 text-xs text-danger">Couldn&apos;t fetch details automatically - enter them manually below.</p>}
                    </Field>
                    <Field label="Title" className="sm:col-span-2">
                      <input value={v.title} onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, title: e.target.value } : row)))} readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} />
                    </Field>
                    <Field label="Views">
                      <input type="number" min="0" value={v.views} onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, views: e.target.value } : row)))} readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} />
                    </Field>
                    <Field label="Likes">
                      <input type="number" min="0" value={v.likes} onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, likes: e.target.value } : row)))} readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} />
                    </Field>
                    <Field label="Duration">
                      <input placeholder="12:18" value={v.duration} onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, duration: e.target.value } : row)))} readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} />
                    </Field>
                    <Field label="Upload date">
                      <input type="date" value={v.publishedOn} onChange={(e) => setTopVideos((prev) => prev.map((row, idx) => (idx === i ? { ...row, publishedOn: e.target.value } : row)))} readOnly={ytConnected} className={`${inputCls} ${ytConnected ? "cursor-not-allowed bg-emerald-50/60 text-ink-soft" : ""}`} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {category.hasSocialStats && (
          <Section title="Social Media Accounts">
            <SocialStatRows rows={socialStats} setRows={setSocialStats} />
          </Section>
        )}

        <Section title="Business Ownership" hint="Prove the business is yours. The steps follow the category you picked.">
          <OwnershipOptions
            categoryId={categoryId}
            hasSeoData={category.hasSeoData}
            gaConnected={gaConnectedInForm}
            youtubeConnected={ytConnected}
            gscConnected={gscConnectedInForm}
            gscAccessConfirmed={gscAccessConfirmed}
            setGscAccessConfirmed={setGscAccessConfirmed}
            draftId={draftId}
            ensureDraft={ensureDraft}
            docs={draftDocs}
            reloadDraft={reloadDraft}
          />
        </Section>

        <Section invalid={bad("assets")} title="Sale Includes">
          <div className="flex flex-col gap-6">
            <Field label="Assets included">
              <AssetListEditor rows={assetRows} setRows={setAssetRows} confirmedAt={null} />
            </Field>
            <Field label="Post-sale support">
              <textarea rows={3} value={saleIncludesSupport} onChange={(e) => setSaleIncludesSupport(e.target.value)} placeholder="e.g. 30 days of email support" className={`${inputCls} w-full`} />
            </Field>
          </div>
        </Section>

        {/* Last section before submit, per the site owner's explicit request
            (2026-09-13): listed last, not before Sale Includes. */}
        <Section title="Questions & Answers" hint="Shown on the published listing in its own Questions & Answers section, above the live Comments feed.">
          <QaListEditor rows={faqRows} setRows={setFaqRows} />
        </Section>

        <label
          className={`relative mt-3 flex cursor-pointer gap-4 rounded-2xl border-[1.5px] bg-paper-raised p-5 pt-6 transition-colors ${
            featuredRequested ? "border-amber-500 bg-amber-50/40" : "border-amber-300 hover:border-amber-500"
          }`}
        >
          {/* Dec 21, 2026: same look as the Featured card label (design D). */}
          <span className="pointer-events-none absolute -top-3 left-5 inline-flex items-center gap-1.5 rounded-full bg-brand-strong px-3 py-1.5 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-amber-300 shadow-[0_6px_14px_-6px_rgba(11,19,36,0.6)]">
            <Sparkles size={11} aria-hidden /> Featured
          </span>
          <input
            type="checkbox"
            checked={featuredRequested}
            onChange={(e) => setFeaturedRequested(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-amber-500"
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
              Feature this listing on the homepage
              <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                ${FEATURED_PRICE_USD} / {FEATURED_DAYS} days
              </span>
            </span>
            <span className="mt-1.5 block text-justify text-sm leading-relaxed text-ink-soft">
              Show it in Featured listings on the homepage and at the top of the marketplace, with a gold Featured label. Nothing is charged now. Once your listing is approved, we&rsquo;ll email you a link to pay in BDT or USD.
            </span>
            <span className="mt-5 block">
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">How it works</span>
              <FeaturedTour
                title={title}
                categoryId={categoryId}
                price={Number(discountedPrice) > 0 && Number(discountedPrice) < Number(price) ? Number(discountedPrice) : Number(price) || 0}
              />
            </span>
          </span>
        </label>

        <div className="border-t border-rule pt-8">
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={saving || savingDraft} className="rounded-md bg-brand px-8 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
              {saving ? "Creating…" : "Create Business"}
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={saving || savingDraft}
              className="rounded-md border border-rule-strong bg-paper-raised px-6 py-3 text-sm font-semibold text-ink hover:border-brand-strong disabled:opacity-60"
            >
              {savingDraft ? "Saving…" : "Save Draft"}
            </button>
            <button
              type="button"
              onClick={handlePreview}
              disabled={saving || savingDraft}
              className="inline-flex items-center gap-1.5 rounded-md border border-rule-strong bg-paper-raised px-6 py-3 text-sm font-semibold text-ink hover:border-brand-strong disabled:opacity-60"
            >
              <Eye size={15} aria-hidden /> Preview
            </button>
            {draftSavedAt && !draftMsg && (
              <span className="text-xs text-ink-faint">
                Last saved {new Date(draftSavedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </span>
            )}
          </div>
          {draftMsg && <p className={`mt-3 text-sm ${draftMsg.ok ? "text-brand-hover" : "text-danger"}`}>{draftMsg.text}</p>}
          <p className="mt-2 text-xs text-ink-faint">
            Save Draft keeps everything you have typed and every screenshot you picked; Preview also shows the listing as buyers will see it (only you can
            open it).
            Documents and connections made inside the cards are already saved.
          </p>
          {submitted && <p className="mt-3 text-sm text-brand-strong">Submitted for review - a Durqo team member verifies every listing before it goes live. Redirecting…</p>}
          {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        </div>
      </form>
    </DashboardShell>
  );
}
