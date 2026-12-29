"use server";

import { gscSiteMatches } from "@/lib/google-extra-connect";
import { lastCompleteMonths } from "@/lib/integrations/income-math";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadListingConnections, restoreConnectedData, withoutLockedColumns } from "@/lib/data/listing-connections.server";
import { CATEGORY_MAP } from "@/lib/categories";
import { FORM_DRAFT_COLUMNS, isFormDraftSlug } from "@/lib/form-draft";
import type { SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import type { SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";

// 28 Dec 2026 (owner: "form er vitorei rakha"): connecting Google Analytics
// or an income source, uploading ownership documents and asking for a live
// call all need a listing id, but the Add New Business form only creates the
// listing on "Create Business". So the form quietly saves a private draft
// (status 'draft', is_form_draft true) the first time one of those is used.
// A form draft is never shown to admins, buyers or in the seller's lists.
// Create Business then fills in that same row and sends it to review.

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function me() {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return { admin, user };
}

async function myDraft(listingId: string) {
  const c = await me();
  if (!c) return null;
  const { data: l } = await c.admin
    .from("listings")
    .select("id, seller_id, status, is_form_draft")
    .eq("id", listingId)
    .maybeSingle();
  if (!l || l.seller_id !== c.user.id || !l.is_form_draft || l.status !== "draft") return null;
  return c;
}

/** Saves the private draft the form needs before connecting or uploading. */
export async function createFormDraft(input: { categoryId: string; title: string; businessUrl?: string }): Promise<R<{ id: string }>> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  if (!CATEGORY_MAP[input.categoryId]) return { ok: false, error: "Choose a category first." };
  const title = input.title.trim().slice(0, 200);
  if (!title) return { ok: false, error: "Type the business title first." };
  // At most 5 open form drafts at a time, so a script can't fill the table.
  const { count } = await c.admin
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", c.user.id)
    .eq("is_form_draft", true);
  if ((count ?? 0) >= 5) {
    // Reuse the newest one instead of failing.
    const { data: last } = await c.admin
      .from("listings")
      .select("id")
      .eq("seller_id", c.user.id)
      .eq("is_form_draft", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last) {
      await c.admin.from("listings").update({ title, category_id: input.categoryId, business_url: input.businessUrl?.trim() || null }).eq("id", last.id);
      return { ok: true, id: last.id };
    }
  }
  const { data, error } = await c.admin
    .from("listings")
    .insert({
      seller_id: c.user.id,
      slug: `draft-${randomUUID()}`,
      category_id: input.categoryId,
      title,
      business_url: input.businessUrl?.trim() || null,
      price: 0,
      status: "draft",
      is_form_draft: true,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't save a draft. Please try again." };
  return { ok: true, id: data.id };
}

/** The seller's newest form draft, so reopening Add New Business continues it. */
export async function findMyFormDraft(draftId?: string): Promise<{
  id: string;
  title: string;
  categoryId: string;
  businessUrl: string;
  formState: Record<string, unknown> | null;
  savedAt: string | null;
} | null> {
  const c = await me();
  if (!c) return null;
  let q = c.admin
    .from("listings")
    .select("id, title, category_id, business_url, form_state, form_saved_at")
    .eq("seller_id", c.user.id)
    .eq("is_form_draft", true)
    .eq("status", "draft");
  // 28 Dec 2026: My Listings opens a chosen draft (?draft=id); otherwise the newest.
  if (draftId && /^[0-9a-f-]{36}$/i.test(draftId)) q = q.eq("id", draftId);
  const { data } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    title: (data.title as string) ?? "",
    categoryId: data.category_id as string,
    businessUrl: (data.business_url as string | null) ?? "",
    formState: (data.form_state as Record<string, unknown> | null) ?? null,
    savedAt: (data.form_saved_at as string | null) ?? null,
  };
}

/** 28 Dec 2026 (owner): Save Draft. Keeps everything typed in the form on the
 *  seller's own private draft; filled back in when they come back. */
export async function saveFormDraftState(listingId: string, state: Record<string, unknown>): Promise<R<{ savedAt: string }>> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Draft not found. Please reload the page." };
  const json = JSON.stringify(state ?? {});
  if (json.length > 400_000) return { ok: false, error: "The draft is too large to save. Please shorten the longest texts." };
  const savedAt = new Date().toISOString();
  const { data: before } = await c.admin.from("listings").select("form_saved_at").eq("id", listingId).maybeSingle();
  const { error } = await c.admin.from("listings").update({ form_state: JSON.parse(json), form_saved_at: savedAt }).eq("id", listingId).eq("is_form_draft", true);
  if (error) return { ok: false, error: "Couldn't save the draft. Please try again." };
  // First save only: one line in the admin activity history, not one per click.
  if (!before?.form_saved_at) {
    await c.admin.from("durqo_events").insert({ event: "listing_draft_saved", actor_id: c.user.id, listing_id: listingId, data: {} });
  }
  return { ok: true, savedAt };
}

/** Keeps the draft's title, URL and category in step with the form (so
 *  Google Analytics and income connections are checked against the right business). */
export async function updateFormDraftBasics(listingId: string, input: { categoryId: string; title: string; businessUrl?: string }): Promise<R> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Draft not found." };
  if (!CATEGORY_MAP[input.categoryId]) return { ok: false, error: "Choose a category first." };
  const title = input.title.trim().slice(0, 200);
  if (!title) return { ok: true };
  await c.admin.from("listings").update({ title, category_id: input.categoryId, business_url: input.businessUrl?.trim() || null }).eq("id", listingId);
  // 28 Dec 2026: a Search Console site connected before the website was typed now matches.
  const { data: gsc } = await c.admin.from("listing_gsc_connections").select("site_url").eq("listing_id", listingId).maybeSingle();
  if (gsc?.site_url) {
    await c.admin
      .from("listing_gsc_connections")
      .update({ site_matches: gscSiteMatches(gsc.site_url as string, input.businessUrl ?? null) })
      .eq("listing_id", listingId);
  }
  return { ok: true };
}

const CHILD_TABLES = [
  "listing_assets",
  "listing_faqs",
  "listing_monthly_stats",
  "listing_seo_data",
  "listing_social_stats",
  "listing_copyright_notes",
  "listing_top_videos",
  "listing_youtube_channel_overview",
];
const FORM_IMAGE_KINDS = ["proof_of_income", "google_analytics", "search_console", "semrush", "ahrefs", "copyright_notes"];

/**
 * Create Business for a form that has a draft: fills in the draft row with
 * the form's values and sends it to review. Only the columns the form
 * itself writes are accepted. Rows left by an earlier failed attempt are
 * cleared first so nothing is saved twice.
 */
export async function submitFormDraft(listingId: string, fields: Record<string, unknown>, slugs: string[]): Promise<R<{ id: string }>> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "This draft was already submitted or can't be found. Please reload the page." };
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) if (FORM_DRAFT_COLUMNS.has(k)) row[k] = v;
  if (typeof row.category_id !== "string" || !CATEGORY_MAP[row.category_id]) return { ok: false, error: "Choose a category." };

  for (const t of CHILD_TABLES) await c.admin.from(t).delete().eq("listing_id", listingId);
  const locks = await loadListingConnections(listingId);
  // 28 Dec 2026 (owner): screenshots saved with the draft stay (they show in the
  // preview and on the listing); Create Business only adds newly picked ones.

  let lastError = "Could not create the listing.";
  for (const slug of slugs.slice(0, 20)) {
    if (!slug || isFormDraftSlug(slug)) continue;
    const { error } = await c.admin
      .from("listings")
      .update({ ...withoutLockedColumns(row, locks), slug, status: "pending_review", is_form_draft: false, form_state: null })
      .eq("id", listingId)
      .eq("is_form_draft", true);
    if (!error) return { ok: true, id: listingId };
    lastError = error.message;
    if (error.code !== "23505" || !error.message.includes("slug")) break;
  }
  return { ok: false, error: lastError };
}

/** If saving the rest of the form fails after submitFormDraft, the listing
 *  goes back to being a private draft (its connections are kept). */
export async function revertFormDraft(listingId: string): Promise<R> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const { data: l } = await c.admin.from("listings").select("id, seller_id, status").eq("id", listingId).maybeSingle();
  if (!l || l.seller_id !== c.user.id || l.status !== "pending_review") return { ok: false, error: "Not found." };
  await c.admin
    .from("listings")
    .update({ status: "draft", is_form_draft: true, slug: `draft-${randomUUID()}` })
    .eq("id", listingId);
  return { ok: true };
}

/** What the form shows inside its cards for a draft: ownership documents,
 *  income connections and the Google Analytics connection. */
export async function getFormDraftState(listingId: string): Promise<
  R<{
    docs: SellerOwnershipDoc[];
    incomeConns: SellerIncomeConn[];
    ga: { status: string; property: string | null } | null;
    images: DraftImage[];
    /** 28 Dec 2026: income read from active connections, US dollars by "YYYY-MM". */
    connectedIncome: Record<string, number>;
  }>
> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Draft not found." };
  const [{ data: docs }, { data: conns }, { data: months }, { data: ga }] = await Promise.all([
    c.admin
      .from("listing_ownership_docs")
      .select("id, name, doc_type, status, review_note, created_at")
      .eq("listing_id", listingId)
      .neq("status", "removed")
      .order("created_at", { ascending: false }),
    c.admin
      .from("listing_income_connections")
      .select("provider, status, error_message, last_synced_at, currency, account_label")
      .eq("listing_id", listingId),
    c.admin.from("listing_connected_income").select("provider").eq("listing_id", listingId),
    c.admin.from("listing_ga_connections").select("status, ga_property_display_name").eq("listing_id", listingId).maybeSingle(),
  ]);
  const active = new Set((conns ?? []).filter((r) => r.status === "active").map((r) => r.provider as string));
  const { data: incRows } = active.size
    ? await c.admin.from("listing_connected_income").select("provider, month, amount, currency").eq("listing_id", listingId)
    : { data: [] };
  const connectedIncome: Record<string, number> = {};
  // With a working connection, a month it reports nothing for earned $0.
  if ((incRows ?? []).some((r) => active.has(r.provider as string) && String(r.currency).toUpperCase() === "USD")) {
    for (const m of lastCompleteMonths(12)) connectedIncome[m] = 0;
  }
  for (const r of incRows ?? []) {
    if (!active.has(r.provider as string) || String(r.currency).toUpperCase() !== "USD") continue;
    const m = String(r.month).slice(0, 7);
    connectedIncome[m] = Math.round(((connectedIncome[m] ?? 0) + Number(r.amount)) * 100) / 100;
  }
  const { data: imgs } = await c.admin
    .from("listing_images")
    .select("id, url, kind, month")
    .eq("listing_id", listingId)
    .in("kind", FORM_IMAGE_KINDS)
    .order("id", { ascending: true });
  return {
    ok: true,
    docs: (docs ?? []) as SellerOwnershipDoc[],
    incomeConns: (conns ?? []).map((r) => ({
      provider: r.provider as SellerIncomeConn["provider"],
      status: r.status as string,
      error: (r.error_message as string | null) ?? null,
      lastSynced: (r.last_synced_at as string | null) ?? null,
      months: (months ?? []).filter((m) => m.provider === r.provider).length,
      currency: (r.currency as string | null) ?? null,
      label: (r.account_label as string | null) ?? null,
    })),
    ga: ga ? { status: ga.status as string, property: (ga.ga_property_display_name as string | null) ?? null } : null,
    connectedIncome,
    images: (imgs ?? []).map((i) => ({
      id: String(i.id),
      kind: i.kind as string,
      month: i.month ? String(i.month).slice(0, 7) : null,
      name: decodeURIComponent(String(i.url).split("/").pop() ?? "file").replace(/^\d+-/, ""),
    })),
  };
}

/** 28 Dec 2026: a screenshot saved with a draft (shown in the preview). */
export type DraftImage = { id: string; kind: string; month: string | null; name: string };

/** The seller removes a screenshot saved with their draft. */
export async function deleteDraftImage(listingId: string, imageId: string): Promise<R> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Draft not found." };
  const { data: img } = await c.admin.from("listing_images").select("id, url, kind").eq("id", imageId).eq("listing_id", listingId).maybeSingle();
  if (!img || !FORM_IMAGE_KINDS.includes(img.kind as string)) return { ok: false, error: "Not found." };
  await c.admin.from("listing_images").delete().eq("id", imageId).eq("listing_id", listingId);
  const m = String(img.url).match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(\?|$)/);
  if (m) await c.admin.storage.from(m[1]).remove([decodeURIComponent(m[2])]);
  return { ok: true };
}

/** 28 Dec 2026 (owner): a seller may delete their own saved draft (never
 *  submitted). Submitted listings can only be deleted by an admin. Removes the
 *  draft's private ownership files too; everything else on the draft
 *  (connections, uploads, checks) is removed with it by the database. */
export async function deleteMyFormDraft(listingId: string): Promise<R> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Only a saved draft that was never submitted can be deleted." };
  const { data: docs } = await c.admin.from("listing_ownership_docs").select("path").eq("listing_id", listingId);
  const paths = (docs ?? []).map((d) => d.path as string).filter(Boolean);
  if (paths.length) await c.admin.storage.from("ownership-docs").remove(paths);
  const { error } = await c.admin
    .from("listings")
    .delete()
    .eq("id", listingId)
    .eq("seller_id", c.user.id)
    .eq("is_form_draft", true)
    .eq("status", "draft");
  if (error) return { ok: false, error: "Couldn't delete the draft. Please try again." };
  await c.admin.from("durqo_events").insert({ event: "listing_draft_deleted", actor_id: c.user.id, listing_id: null, data: { listing_id: listingId } });
  return { ok: true };
}

/** Clean-up when Create Business fails part-way for a listing created in one
 *  go (no saved draft): removes the seller's own just-created listing. */
export async function rollbackNewListing(listingId: string): Promise<R> {
  const c = await me();
  if (!c) return { ok: false, error: "Please log in again." };
  const since = new Date(Date.now() - 30 * 60000).toISOString();
  await c.admin
    .from("listings")
    .delete()
    .eq("id", listingId)
    .eq("seller_id", c.user.id)
    .eq("status", "pending_review")
    .gte("created_at", since);
  return { ok: true };
}

/** 28 Dec 2026 (owner: preview while listing and for saved drafts): writes the
 *  form's own columns into the private draft row (still a draft, nothing
 *  submitted), and clears the tables next to it so the form can write them
 *  fresh. The draft's preview page then shows the listing as buyers would. */
export async function fillFormDraftForPreview(listingId: string, fields: Record<string, unknown>): Promise<R<{ slug: string }>> {
  const c = await myDraft(listingId);
  if (!c) return { ok: false, error: "Draft not found. Please reload the page." };
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!FORM_DRAFT_COLUMNS.has(k)) continue;
    if (typeof v === "number" && !Number.isFinite(v)) continue; // a half-typed number is left out of the preview
    row[k] = v;
  }
  if (typeof row.category_id !== "string" || !CATEGORY_MAP[row.category_id]) delete row.category_id;
  const locks = await loadListingConnections(listingId);
  const { data, error } = await c.admin.from("listings").update(withoutLockedColumns(row, locks)).eq("id", listingId).eq("is_form_draft", true).select("slug").single();
  if (error || !data) return { ok: false, error: "Couldn't prepare the preview. Check the numbers you typed and try again." };
  for (const t of CHILD_TABLES) await c.admin.from(t).delete().eq("listing_id", listingId);
  return { ok: true, slug: data.slug as string };
}

/** 28 Dec 2026 (owner: connected numbers are locked and update by themselves):
 *  after the form rewrote a listing's rows (preview or Create Business), put
 *  the connected income months and Search Console numbers back. */
export async function restoreMyConnectedData(listingId: string): Promise<R> {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { ok: false, error: "Backend isn't connected yet." };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You need to be logged in." };
  const { data: l } = await admin.from("listings").select("seller_id").eq("id", listingId).maybeSingle();
  if (!l || l.seller_id !== user.id) return { ok: false, error: "Listing not found." };
  await restoreConnectedData(listingId);
  return { ok: true };
}
